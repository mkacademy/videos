/** Selected color per status: 0 PENDING (grey), 1 APPROVED, 2 REJECTED. */
const STATUS_COLORS: Record<number, string> = { 0: '#666666', 1: '#2e7d32', 2: '#c62828' };

export const statusColor = (status: number | undefined): string =>
  STATUS_COLORS[status ?? 0] ?? STATUS_COLORS[0];
