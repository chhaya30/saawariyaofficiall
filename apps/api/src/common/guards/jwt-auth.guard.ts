import { CanActivate, ExecutionContext, Injectable, UnauthorizedException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { ConfigService } from '@nestjs/config';
import { Request } from 'express';
import { PrismaService } from '../../prisma/prisma.service';

export interface AuthenticatedRequest extends Request {
  user: { sub: string; email: string; role: 'CUSTOMER' | 'ADMIN' | 'STAFF' };
}

@Injectable()
export class JwtAuthGuard implements CanActivate {
  constructor(private readonly jwt: JwtService, private readonly config: ConfigService, private readonly prisma: PrismaService) {}
  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest<AuthenticatedRequest>();
    const header = request.headers['authorization'];
    const token = typeof header === 'string' && header.startsWith('Bearer ') ? header.slice(7) : '';
    if (!token) throw new UnauthorizedException('Bearer token required');
    let payload: { sub: string; email: string; role: 'CUSTOMER' | 'ADMIN' | 'STAFF' };
    try {
      payload = await this.jwt.verifyAsync<{ sub: string; email: string; role: 'CUSTOMER' | 'ADMIN' | 'STAFF' }>(token, { secret: this.config.get<string>('JWT_SECRET') });
    } catch {
      throw new UnauthorizedException('Invalid or expired access token');
    }
    const user = await this.prisma.user.findUnique({ where: { id: payload.sub }, select: { id: true, email: true, role: true, isActive: true } });
    if (!user || !user.isActive) throw new UnauthorizedException('Account is unavailable');
    request.user = { sub: user.id, email: user.email, role: user.role };
    return true;
  }
}
