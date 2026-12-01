export interface NotificationDTO {
  id: number;
  type?: string;
  alertId?: number | null;
  title: string;
  message: string;
  targetUrl?: string;
  read: boolean;
  createdAt: string;
}

export interface NotificationListDTO {
  items: NotificationDTO[];
  unreadCount: number;
  page?: number;
  size?: number;
  totalItems?: number;
  totalPages?: number;
  hasUnreadSuspiciousLoginAlert?: boolean;
}

