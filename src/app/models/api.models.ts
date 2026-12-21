/** Shared request/response shapes used by every API service. */

/** Query sent with every list endpoint. */
export interface PageQuery {
  /** 1-based page number. */
  page: number;
  pageSize: number;
  search?: string;
  sortBy?: string;
  sortDir?: 'asc' | 'desc';
  /** Any extra filters, e.g. { status: 'Pending' }. Empty values are not sent. */
  filters?: Record<string, string | number | boolean | undefined>;
}

/** Paginated wrapper returned by every list endpoint. */
export interface Paginated<T> {
  items: T[];
  total: number;
  page: number;
  pageSize: number;
  totalPages: number;
}

/** Field name -> messages, as returned with a 400. */
export type FieldErrors = Record<string, string[]>;

/** Body of any failed response from the API. */
export interface ApiErrorBody {
  message: string;
  fieldErrors?: FieldErrors;
}

/** What the UI works with after an HTTP failure. */
export type ApiErrorKind = 'validation' | 'unauthorized' | 'forbidden' | 'not-found' | 'server' | 'offline' | 'timeout' | 'unknown';

export interface ApiError {
  kind: ApiErrorKind;
  status: number;
  message: string;
  fieldErrors: FieldErrors;
  /** True for errors where pressing Retry can help (server / offline / timeout / unknown). */
  retryable: boolean;
}

/** Envelope for create / update / delete results. */
export interface MutationResult<T> {
  item: T;
  message: string;
}
