export interface ImportError {

  rowNumber: number;

  message: string;
}

export interface ImportResult {

  /** Tổng số dòng dữ liệu đọc được trong file import */
  totalCount?: number;

  successCount: number;

  failureCount: number;

  /** True when the whole file was rejected and no rows were saved. */
  rolledBack?: boolean;

  errors: ImportError[];
}