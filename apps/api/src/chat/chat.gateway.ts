import {
  ConnectedSocket,
  MessageBody,
  SubscribeMessage,
  WebSocketGateway,
  WebSocketServer,
} from '@nestjs/websockets';
import type { Server, Socket } from 'socket.io';

@WebSocketGateway({
  namespace: '/ws/chat',
  cors: { origin: '*' },
})
export class ChatGateway {
  @WebSocketServer()
  server: Server;

  @SubscribeMessage('joinRoom')
  handleJoinRoom(@ConnectedSocket() client: Socket, @MessageBody() data: { chatRoomId: string }) {
    if (data?.chatRoomId) {
      client.join(data.chatRoomId);
    }
    return { joined: data?.chatRoomId };
  }

  emitNewMessage(chatRoomId: string, payload: unknown) {
    this.server?.to(chatRoomId).emit('newMessage', payload);
  }

  emitReadReceipt(chatRoomId: string, payload: { userId: string; readAt: string }) {
    this.server?.to(chatRoomId).emit('messagesRead', payload);
  }
}
