export interface Store {
  id: string;
  name: string;
  latitude: number;
  longitude: number;
}

export interface CurrentReservation {
  buyer_id: string;
  expires_at: string;
  time_remaining_seconds: number;
}

export interface Listing {
  id: string;
  title: string;
  price_cents: number;
  category: string;
  store: Store;
  status: 'active' | 'reserved' | 'sold';
  current_reservation?: CurrentReservation | null;
  created_at: string;
}

export interface PaginatedListings {
  count: number;
  page: number;
  page_size: number;
  results: Listing[];
}

export interface ReservationResult {
  id: string;
  listing_id: string;
  buyer_id: string;
  status: 'active' | 'completed' | 'expired';
  expires_at: string;
  message?: string;
}

export interface APIError {
  error: string;
}
