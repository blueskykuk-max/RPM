import { Body, Controller, Get, HttpCode, HttpStatus, Param, Post, Req, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiProperty, ApiPropertyOptional, ApiTags } from '@nestjs/swagger';
import { IsNotEmpty, IsOptional, IsString } from 'class-validator';
import { AccountStatusGuard } from '../auth/guards/account-status.guard';
import { AuthenticatedRequest, JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { ChatService } from './chat.service';

class CreateChatRoomDto {
  @ApiProperty()
  @IsString()
  @IsNotEmpty()
  targetUserId: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  jobPostId?: string;
}

class SendMessageDto {
  @ApiPropertyOptional({ example: 'TEXT', description: 'TEXT | IMAGE | FILE | CONTRACT_CARD' })
  @IsOptional()
  @IsString()
  messageType?: string;

  @ApiPropertyOptional({ example: '안녕하세요! 내일 오전 9시까지 도착하겠습니다.' })
  @IsOptional()
  @IsString()
  content?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  fileUrl?: string;
}

class BlockUserDto {
  @ApiPropertyOptional({ example: '부적절한 언어 사용' })
  @IsOptional()
  @IsString()
  reason?: string;
}

@ApiTags('Chat & Blocks')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard)
@Controller()
export class ChatController {
  constructor(private readonly chatService: ChatService) {}

  @Post('chats')
  @UseGuards(AccountStatusGuard)
  @ApiOperation({ summary: '1:1 채팅방 생성 또는 기존 방 조회' })
  createRoom(@Req() req: AuthenticatedRequest, @Body() dto: CreateChatRoomDto) {
    return this.chatService.createOrGetRoom(req.user!.id, dto.targetUserId, dto.jobPostId);
  }

  @Get('chats')
  @ApiOperation({ summary: '내 채팅방 목록 및 읽지 않은 메시지 수 조회' })
  listRooms(@Req() req: AuthenticatedRequest) {
    return this.chatService.listMyRooms(req.user!.id);
  }

  @Get('chats/:chatId/messages')
  @ApiOperation({ summary: '채팅방 메시지 조회 및 읽음 처리' })
  getMessages(@Param('chatId') chatId: string, @Req() req: AuthenticatedRequest) {
    return this.chatService.getMessages(chatId, req.user!.id);
  }

  @Post('chats/:chatId/messages')
  @UseGuards(AccountStatusGuard)
  @ApiOperation({ summary: '채팅 메시지 전송 (WebSocket 실시간 브로드캐스트 + 상대방 알림)' })
  sendMessage(
    @Param('chatId') chatId: string,
    @Req() req: AuthenticatedRequest,
    @Body() dto: SendMessageDto,
  ) {
    return this.chatService.sendMessage(chatId, req.user!.id, dto);
  }

  @Post('chats/messages/:messageId/report')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: '부적절 메시지 신고' })
  reportMessage(@Param('messageId') messageId: string, @Req() req: AuthenticatedRequest) {
    return this.chatService.reportMessage(messageId, req.user!.id);
  }

  @Post('users/:targetUserId/block')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: '사용자 차단 (채팅 송수신 차단)' })
  blockUser(
    @Param('targetUserId') targetUserId: string,
    @Req() req: AuthenticatedRequest,
    @Body() dto: BlockUserDto,
  ) {
    return this.chatService.blockUser(req.user!.id, targetUserId, dto.reason);
  }
}
