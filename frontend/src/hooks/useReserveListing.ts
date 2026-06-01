import { useState } from 'react';
import { Listing, ReservationResult } from '../types';
import { updateSandboxListing } from './useListings';

interface ReserveError {
  message: string;
  type: 'already-reserved' | 'listing-not-reservable' | 'network' | 'bad-request' | 'unknown';
  statusCode?: number;
}

interface UseReserveListingProps {
  buyerId: string;
  isSandbox: boolean;
  onSuccess?: (result: ReservationResult) => void;
  onFailure?: (error: ReserveError) => void;
}

export const useReserveListing = (props: UseReserveListingProps) => {
  const { buyerId, isSandbox, onSuccess, onFailure } = props;
  const [isReserving, setIsReserving] = useState<string | null>(null); // holds listing ID currently reserving

  const reserveListing = async (
    listing: Listing,
    updateListingsState: (updater: (prev: Listing[]) => Listing[]) => void
  ) => {
    const listingId = listing.id;
    setIsReserving(listingId);
    
    // Generate idempotency key
    const idempotencyKey = crypto.randomUUID();
    
    // Save previous state for rollback
    const originalListingState = { ...listing };

    // 1. OPTIMISTIC UPDATE: Change status to 'reserved' and set mock reservation in local UI
    updateListingsState(prev => 
      prev.map(l => {
        if (l.id === listingId) {
          return {
            ...l,
            status: 'reserved',
            current_reservation: {
              buyer_id: buyerId,
              expires_at: new Date(Date.now() + 30 * 60 * 1000).toISOString(),
              time_remaining_seconds: 1800
            }
          };
        }
        return l;
      })
    );

    // Helper function to rollback UI state on failure
    const rollback = () => {
      updateListingsState(prev => 
        prev.map(l => l.id === listingId ? originalListingState : l)
      );
    };

    // 2. Execution Phase
    if (isSandbox) {
      // Simulate API latency
      await new Promise(resolve => setTimeout(resolve, 800));

      // Demonstration trigger: Let "Makita Circular Saw" (SN-TOOL-3006) represent a sold item (422)
      if (listing.title.includes("Makita")) {
        rollback();
        const err: ReserveError = {
          message: "Listing is not in a reservable state (Makita saw requires inspection validation)",
          type: 'listing-not-reservable',
          statusCode: 422
        };
        onFailure?.(err);
        setIsReserving(null);
        return;
      }

      // Demonstration trigger: Let "Yamaha P-125" represent already reserved by another buyer (409)
      if (listing.title.includes("Yamaha")) {
        rollback();
        const err: ReserveError = {
          message: "Listing is already reserved by another buyer (Marcus Wright)",
          type: 'already-reserved',
          statusCode: 409
        };
        onFailure?.(err);
        setIsReserving(null);
        return;
      }

      // Demonstration trigger: Let "Dewalt" represent a transient network error / 5xx to test rollback
      if (listing.title.includes("Dewalt")) {
        rollback();
        const err: ReserveError = {
          message: "Server error (500 Internal Server Error) during reservation execution. Rolled back.",
          type: 'network',
          statusCode: 500
        };
        onFailure?.(err);
        setIsReserving(null);
        return;
      }

      // Happy path for sandbox
      updateSandboxListing(listingId, {
        status: 'reserved',
        current_reservation: {
          buyer_id: buyerId,
          expires_at: new Date(Date.now() + 30 * 60 * 1000).toISOString(),
          time_remaining_seconds: 1800
        }
      });

      const mockSuccess: ReservationResult = {
        id: crypto.randomUUID(),
        listing_id: listingId,
        buyer_id: buyerId,
        status: 'active',
        expires_at: new Date(Date.now() + 30 * 60 * 1000).toISOString()
      };
      
      onSuccess?.(mockSuccess);
      setIsReserving(null);
    } else {
      // Hit real PostgreSQL Django server
      try {
        const response = await fetch(`http://localhost:8000/api/v1/listings/${listingId}/reserve`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json'
          },
          body: JSON.stringify({
            buyer_id: buyerId,
            idempotency_key: idempotencyKey
          })
        });

        const data = await response.json();

        if (response.status === 201 || response.status === 200) {
          // Success! Commit changes (already set optimistically)
          onSuccess?.(data);
        } else {
          // Server returned client error or conflict, roll back!
          rollback();
          let errType: ReserveError['type'] = 'unknown';
          if (response.status === 409) errType = 'already-reserved';
          else if (response.status === 422) errType = 'listing-not-reservable';
          else if (response.status === 400) errType = 'bad-request';
          else if (response.status >= 500) errType = 'network';

          const err: ReserveError = {
            message: data.error || "Reservation failed.",
            type: errType,
            statusCode: response.status
          };
          onFailure?.(err);
        }
      } catch (e) {
        // Network connection error
        rollback();
        const err: ReserveError = {
          message: "Network error: Failed to connect to the Django reservation server. Optimistic update rolled back.",
          type: 'network',
          statusCode: 503
        };
        onFailure?.(err);
      } finally {
        setIsReserving(null);
      }
    }
  };

  return { reserveListing, isReserving };
};
