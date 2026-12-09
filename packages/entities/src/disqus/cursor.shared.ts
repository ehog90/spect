export interface Cursor {
  prev?: unknown;
  hasNext: boolean;
  next: string;
  hasPrev: boolean;
  total?: unknown;
  id: string;
  more: boolean;
}

export interface DisqusCursoredResponse<T> {
  cursor: Cursor;
  code: number;
  response: T[];
}
