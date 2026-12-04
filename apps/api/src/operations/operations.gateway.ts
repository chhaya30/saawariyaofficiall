import { ConnectedSocket, MessageBody, OnGatewayConnection, OnGatewayDisconnect, SubscribeMessage, WebSocketGateway, WebSocketServer } from '@nestjs/websockets';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { Server, Socket } from 'socket.io';

@WebSocketGateway({ namespace: '/operations', cors: { origin: (process.env.STOREFRONT_URL ?? 'http://localhost:3000').split(',').map(origin => origin.trim()).filter(Boolean), credentials: true } })
export class OperationsGateway implements OnGatewayConnection, OnGatewayDisconnect {
  @WebSocketServer() server!: Server;
  private readonly staffSockets = new Set<string>();
  constructor(private readonly jwt: JwtService, private readonly config: ConfigService) {}

  async handleConnection(client: Socket) {
    try {
      const token = client.handshake.auth?.token as string | undefined;
      if (!token) throw new Error('Missing token');
      const payload = await this.jwt.verifyAsync(token, { secret: this.config.getOrThrow<string>('JWT_SECRET') });
      if (!['ADMIN', 'STAFF'].includes(payload.role)) throw new Error('Staff access required');
      this.staffSockets.add(client.id);
      client.join('staff-operations');
    } catch { client.disconnect(true); }
  }
  handleDisconnect(client: Socket) { this.staffSockets.delete(client.id); }
  emitInventoryUpdate(payload: Record<string, unknown>) {
    if (this.staffSockets.size) this.server.to('staff-operations').emit('inventory.updated', payload);
  }
  emitStoreSale(payload: Record<string, unknown>) {
    if (this.staffSockets.size) this.server.to('staff-operations').emit('store-sale.created', payload);
  }
}
