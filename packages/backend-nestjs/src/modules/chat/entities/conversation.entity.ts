import {
    Column,
    CreateDateColumn,
    Entity,
    Index,
    JoinColumn,
    ManyToOne,
    OneToMany,
    PrimaryGeneratedColumn,
    UpdateDateColumn,
} from 'typeorm';
import { ConversationType } from '@gym/shared';
import { User } from 'src/modules/user/entities/user.entity';
import { Message } from './message.entity';

@Entity('conversation')
@Index('idx_conversation_owner_type', ['ownerId', 'type'])
export class Conversation {
    @PrimaryGeneratedColumn()
    conversationId!: number;

    @Column({ type: 'enum', enum: ConversationType, default: ConversationType.AI_ASSISTANT })
    type!: ConversationType;

    @Column({ name: 'owner_id', type: 'int' })
    ownerId!: string;

    @ManyToOne(() => User, { onDelete: 'CASCADE' })
    @JoinColumn({ name: 'owner_id' })
    owner!: User;

    @Column({ name: 'peer_id', type: 'int', nullable: true })
    peerId?: string | null;

    @ManyToOne(() => User, { nullable: true, onDelete: 'SET NULL' })
    @JoinColumn({ name: 'peer_id' })
    peer?: User | null;

    @Column({ type: 'varchar', length: 255, nullable: true })
    title?: string | null;

    @CreateDateColumn()
    createdAt!: Date;

    @UpdateDateColumn()
    updatedAt!: Date;

    @OneToMany(() => Message, (message) => message.conversation)
    messages?: Message[];
}
