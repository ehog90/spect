import { Entity, ObjectIdColumn, ObjectID, Column } from 'typeorm';

export class CommentBody {
  @Column()
  disqusId: string;

  @Column()
  time: Date;
}

export class Comment {
  @ObjectIdColumn()
  dbId: ObjectID;

  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  @Column((type) => CommentBody)
  comment: CommentBody;
}

@Entity({ name: 'comments-ttl' })
export class CommentsTtl extends Comment {}
