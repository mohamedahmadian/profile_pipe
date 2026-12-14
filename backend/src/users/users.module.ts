import { Module } from '@nestjs/common'
import { SmsModule } from '../sms/sms.module'
import { UsersController } from './users.controller'
import { UsersService } from './users.service'

@Module({
  imports: [SmsModule],
  controllers: [UsersController],
  providers: [UsersService],
})
export class UsersModule {}
