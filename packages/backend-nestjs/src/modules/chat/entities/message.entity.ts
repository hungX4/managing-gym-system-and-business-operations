import {
    Column,
    CreateDateColumn,
    Entity,
    Index,
    JoinColumn,
    ManyToOne,
    PrimaryGeneratedColumn,
} from 'typeorm';
import { MessageSenderType } from '@gym/shared';
import { User } from 'src/modules/user/entities/user.entity';
import { Conversation } from './conversation.entity';

@Entity('message')
@Index('idx_message_conversation_created_at', ['conversationId', 'createdAt'])
export class Message {
    @PrimaryGeneratedColumn()
    messageId!: number;

    @Column({ name: 'conversation_id' })
    conversationId!: number;

    @ManyToOne(() => Conversation, (conversation) => conversation.messages, { onDelete: 'CASCADE' })
    @JoinColumn({ name: 'conversation_id' })
    conversation!: Conversation;

    @Column({ type: 'enum', enum: MessageSenderType })
    senderType!: MessageSenderType;

    @Column({ name: 'sender_id', type: 'int', nullable: true })
    senderId?: string | null;

    @ManyToOne(() => User, { nullable: true, onDelete: 'SET NULL' })
    @JoinColumn({ name: 'sender_id' })
    sender?: User | null;

    @Column({ type: 'text' })
    content!: string;

    @Column({ type: 'json', nullable: true })
    metadata?: Record<string, any> | null;

    @CreateDateColumn()
    createdAt!: Date;
}
