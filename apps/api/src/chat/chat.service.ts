import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { ChatGateway } from './chat.gateway';

@Injectable()
export class ChatService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly chatGateway: ChatGateway,
  ) {}

  private async assertNotBlocked(userA: string, userB: string) {
    const block = await this.prisma.userBlock.findFirst({
      where: {
        OR: [
          { blockerId: userA, blockedId: userB },
          { blockerId: userB, blockedId: userA },
        ],
      },
    });
    if (block) {
      throw new ForbiddenException({
        code: 'USER_BLOCKED',
        message: '차단된 사용자와는 채팅을 진행할 수 없습니다.',
      });
    }
  }

  async createOrGetRoom(userId: string, targetUserId: string, jobPostId?: string) {
    if (userId === targetUserId) {
      throw new BadRequestException({ code: 'CANNOT_CHAT_SELF', message: '본인과 채팅방을 생성할 수 없습니다.' });
    }
    await this.assertNotBlocked(userId, targetUserId);

    const existingRooms = await this.prisma.chatRoom.findMany({
      where: {
        ...(jobPostId ? { jobPostId } : {}),
        participants: { some: { userId } },
        AND: { participants: { some: { userId: targetUserId } } },
      },
      include: {
        participants: { include: { user: { select: { id: true, name: true } } } },
        jobPost: { select: { id: true, title: true } },
      },
    });

    if (existingRooms.length > 0) {
      return existingRooms[0];
    }

    return this.prisma.chatRoom.create({
      data: {
        jobPostId,
        participants: {
          create: [{ userId }, { userId: targetUserId }],
        },
      },
      include: {
        participants: { include: { user: { select: { id: true, name: true } } } },
        jobPost: { select: { id: true, title: true } },
      },
    });
  }

  async listMyRooms(userId: string) {
    const rooms = await this.prisma.chatRoom.findMany({
      where: { participants: { some: { userId } } },
      include: {
        jobPost: { select: { id: true, title: true } },
        participants: { include: { user: { select: { id: true, name: true } } } },
        messages: { orderBy: { createdAt: 'desc' }, take: 1 },
      },
      orderBy: { updatedAt: 'desc' },
    });

    return Promise.all(
      rooms.map(async (room) => {
        const me = room.participants.find((p) => p.userId === userId);
        const unreadCount = await this.prisma.chatMessage.count({
          where: {
            chatRoomId: room.id,
            senderId: { not: userId },
            ...(me?.lastReadAt ? { createdAt: { gt: me.lastReadAt } } : {}),
          },
        });
        return {
          ...room,
          lastMessage: room.messages[0] ?? null,
          unreadCount,
        };
      }),
    );
  }

  async getMessages(chatRoomId: string, userId: string) {
    const participant = await this.prisma.chatParticipant.findUnique({
      where: { chatRoomId_userId: { chatRoomId, userId } },
    });
    if (!participant) {
      throw new ForbiddenException({ code: 'CHAT_ACCESS_DENIED', message: '채팅방 참여자만 열람할 수 있습니다.' });
    }

    const now = new Date();
    await this.prisma.chatParticipant.update({
      where: { id: participant.id },
      data: { lastReadAt: now },
    });
    this.chatGateway.emitReadReceipt(chatRoomId, { userId, readAt: now.toISOString() });

    return this.prisma.chatMessage.findMany({
      where: { chatRoomId },
      include: { sender: { select: { id: true, name: true } } },
      orderBy: { createdAt: 'asc' },
      take: 100,
    });
  }

  async sendMessage(
    chatRoomId: string,
    senderId: string,
    dto: { messageType?: string; content?: string; fileUrl?: string },
  ) {
    const participants = await this.prisma.chatParticipant.findMany({
      where: { chatRoomId },
    });
    const senderParticipant = participants.find((p) => p.userId === senderId);
    if (!senderParticipant) {
      throw new ForbiddenException({ code: 'CHAT_ACCESS_DENIED', message: '채팅방 참여자만 메시지를 보낼 수 있습니다.' });
    }

    const peer = participants.find((p) => p.userId !== senderId);
    if (peer) {
      await this.assertNotBlocked(senderId, peer.userId);
    }

    const message = await this.prisma.chatMessage.create({
      data: {
        chatRoomId,
        senderId,
        messageType: dto.messageType ?? 'TEXT',
        content: dto.content,
        fileUrl: dto.fileUrl,
      },
      include: { sender: { select: { id: true, name: true } } },
    });

    await this.prisma.chatRoom.update({
      where: { id: chatRoomId },
      data: { updatedAt: new Date() },
    });

    await this.prisma.chatParticipant.update({
      where: { id: senderParticipant.id },
      data: { lastReadAt: new Date() },
    });

    this.chatGateway.emitNewMessage(chatRoomId, message);

    if (peer) {
      await this.prisma.notification.create({
        data: {
          userId: peer.userId,
          type: 'CHAT_MESSAGE',
          title: `${message.sender.name}님의 새 메시지`,
          body: dto.content ?? '파일/이미지가 도착했습니다.',
          referenceId: chatRoomId,
        },
      });
    }

    return message;
  }

  async reportMessage(messageId: string, reporterId: string) {
    const msg = await this.prisma.chatMessage.findUnique({ where: { id: messageId } });
    if (!msg) {
      throw new NotFoundException({ code: 'MESSAGE_NOT_FOUND', message: '메시지를 찾을 수 없습니다.' });
    }
    const updated = await this.prisma.chatMessage.update({
      where: { id: messageId },
      data: { isReported: true },
    });
    await this.prisma.auditLog.create({
      data: {
        actorId: reporterId,
        actorType: 'USER',
        action: 'CHAT_MESSAGE_REPORTED',
        resourceType: 'CHAT_MESSAGE',
        resourceId: messageId,
      },
    });
    return updated;
  }

  async blockUser(blockerId: string, blockedId: string, reason?: string) {
    if (blockerId === blockedId) {
      throw new BadRequestException({ code: 'CANNOT_BLOCK_SELF', message: '본인을 차단할 수 없습니다.' });
    }
    return this.prisma.userBlock.upsert({
      where: { blockerId_blockedId: { blockerId, blockedId } },
      update: { reason },
      create: { blockerId, blockedId, reason },
    });
  }
}
