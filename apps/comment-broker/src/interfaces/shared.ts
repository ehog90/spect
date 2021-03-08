export interface Cursor {
  prev?: any;
  hasNext: boolean;
  next: string;
  hasPrev: boolean;
  total?: any;
  id: string;
  more: boolean;
}

export interface DisqusCursoredResponse<T> {
  cursor: Cursor;
  code: number;
  response: T[];
}
