/* eslint-disable @typescript-eslint/no-unused-vars */
import { Column, Entity, ObjectID, ObjectIdColumn } from 'typeorm';

export class Benchmark {
  @Column({ name: 'd' })
  time: Date;

  @Column({ name: 'r' })
  reputation: number;

  @Column({ name: 'l' })
  reeputationLabel: string;

  @Column({ name: 'lc' })
  likes: number;

  @Column({ name: 'pc' })
  posts: number;
}

export class UserNames {
  @Column({ name: 'd' })
  displayName: string;

  @Column({ name: 'u' })
  userName: string;
}

@Entity({ name: 'users' })
export class User {
  @ObjectIdColumn()
  dbId: ObjectID;

  @Column({ name: 'userId' })
  userId: string;

  @Column({ name: 'about' })
  about: string;

  @Column({ name: 'kw' })
  keywords: string[];

  @Column({ name: 'cn' })
  customName: string;

  @Column({ name: 'li' })
  lifeIndex: number;

  @Column({ name: 'label' })
  label?: string;

  @Column({ name: 'blocked' })
  blocked: boolean;

  @Column({ name: 'lastSeen' })
  lastSeen: Date;

  @Column({ name: 'joinDate' })
  joinDate: Date;

  @Column({ name: 'updated' })
  updated: Date;

  @Column({ name: 'flagbot' })
  flagbot?: boolean;

  @Column({ name: 'status' })
  status: 'DELETED' | 'ALIVE';

  @Column((type: any) => Benchmark)
  private bm: Benchmark;

  @Column((type: any) => UserNames)
  private names: UserNames;

  public get benchmark() {
    return this.bm;
  }
  public get userNames() {
    return this.names;
  }
}
