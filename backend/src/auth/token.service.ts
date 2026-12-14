import { Injectable } from '@nestjs/common'
import { ConfigService } from '@nestjs/config'
import { JwtService, type JwtSignOptions } from '@nestjs/jwt'

export type TokenType = 'access' | 'refresh'

@Injectable()
export class TokenService {
  constructor(
    private readonly jwt: JwtService,
    private readonly config: ConfigService,
  ) {}

  private secretFor(type: TokenType) {
    const name = type === 'access' ? 'JWT_ACCESS_SECRET' : 'JWT_REFRESH_SECRET'
    const value = this.config.get<string>(name)
    if (!value) throw new Error(`${name} is not configured`)
    return value
  }

  private ttlFor(type: TokenType) {
    const name = type === 'access' ? 'ACCESS_TOKEN_TTL' : 'REFRESH_TOKEN_TTL'
    return this.config.get<string>(name) ?? (type === 'access' ? '1h' : '7d')
  }

  sign(userId: string, type: TokenType) {
    return this.jwt.signAsync(
      { typ: type },
      {
        secret: this.secretFor(type),
        subject: userId,
        algorithm: 'HS256',
        expiresIn: this.ttlFor(type) as JwtSignOptions['expiresIn'],
      },
    )
  }

  async signPair(userId: string) {
    const [accessToken, refreshToken] = await Promise.all([this.sign(userId, 'access'), this.sign(userId, 'refresh')])
    return { accessToken, refreshToken }
  }

  /** Returns the user id when the token is valid, otherwise null. */
  async verify(token: string, type: TokenType): Promise<string | null> {
    try {
      const payload = await this.jwt.verifyAsync<{ typ?: string; sub?: string }>(token, {
        secret: this.secretFor(type),
        algorithms: ['HS256'],
      })
      if (payload.typ !== type || !payload.sub) return null
      return payload.sub
    } catch {
      return null
    }
  }
}
