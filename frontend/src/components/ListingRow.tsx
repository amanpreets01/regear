import React from 'react';
import { Listing } from '../types';
import { CountdownTimer } from './CountdownTimer';
import { Camera, Music, Wrench } from 'lucide-react';

interface ListingRowProps {
  listing: Listing;
  currentUserId: string;
  isReserving: boolean;
  onReserve: (listing: Listing) => void;
  onExpire: (listingId: string) => void;
}

export const ListingRow: React.FC<ListingRowProps> = ({
  listing,
  currentUserId,
  isReserving,
  onReserve,
  onExpire
}) => {
  const getCategoryIcon = (category: string) => {
    switch (category.toLowerCase()) {
      case 'cameras':
        return <Camera size={16} className="text-cyan" />;
      case 'instruments':
        return <Music size={16} className="text-teal" />;
      case 'tools':
        return <Wrench size={16} className="text-amber" />;
      default:
        return null;
    }
  };

  const formatPrice = (cents: number) => {
    return new Intl.NumberFormat('en-US', {
      style: 'currency',
      currency: 'USD'
    }).format(cents / 100);
  };

  // Determine reservation status
  const isReserved = listing.status === 'reserved';
  const isSold = listing.status === 'sold';
  const isReservedByMe = isReserved && listing.current_reservation?.buyer_id === currentUserId;
  const isReservedByOther = isReserved && !isReservedByMe;

  // Row status text/badge
  let statusBadge = (
    <span style={{
      display: 'inline-flex',
      alignItems: 'center',
      padding: '4px 8px',
      borderRadius: '6px',
      fontSize: '0.8rem',
      fontWeight: '600',
      backgroundColor: 'rgba(16, 185, 129, 0.15)',
      color: 'var(--color-teal)',
      border: '1px solid rgba(16, 185, 129, 0.3)'
    }}>
      Available
    </span>
  );

  if (isSold) {
    statusBadge = (
      <span style={{
        display: 'inline-flex',
        alignItems: 'center',
        padding: '4px 8px',
        borderRadius: '6px',
        fontSize: '0.8rem',
        fontWeight: '600',
        backgroundColor: 'rgba(255, 255, 255, 0.05)',
        color: 'var(--text-muted)',
        border: '1px solid rgba(255, 255, 255, 0.1)'
      }}>
        Sold
      </span>
    );
  } else if (isReserved) {
    statusBadge = (
      <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
        <span style={{
          display: 'inline-flex',
          alignItems: 'center',
          alignSelf: 'flex-start',
          padding: '4px 8px',
          borderRadius: '6px',
          fontSize: '0.8rem',
          fontWeight: '600',
          backgroundColor: isReservedByMe ? 'rgba(59, 130, 246, 0.15)' : 'rgba(239, 68, 68, 0.1)',
          color: isReservedByMe ? 'var(--color-cyan)' : '#ef4444',
          border: `1px solid ${isReservedByMe ? 'rgba(59, 130, 246, 0.3)' : 'rgba(239, 68, 68, 0.2)'}`
        }}>
          {isReservedByMe ? 'Held by You' : 'Reserved'}
        </span>
        {listing.current_reservation && (
          <CountdownTimer 
            expiresAt={listing.current_reservation.expires_at} 
            onExpire={() => onExpire(listing.id)} 
          />
        )}
      </div>
    );
  }

  // Determine button state
  let buttonText = 'Reserve';
  let buttonDisabled = false;
  let buttonStyle: React.CSSProperties = {
    backgroundColor: 'var(--color-cyan)',
    color: 'var(--bg-space-dark)',
    boxShadow: '0 0 10px var(--color-cyan-glow)'
  };

  if (isReserving) {
    buttonText = 'Reserving...';
    buttonDisabled = true;
    buttonStyle = {
      backgroundColor: 'var(--color-steel)',
      color: 'var(--text-muted)'
    };
  } else if (isSold) {
    buttonText = 'Sold Out';
    buttonDisabled = true;
    buttonStyle = {
      backgroundColor: 'rgba(255,255,255,0.02)',
      color: 'var(--text-muted)',
      border: '1px solid rgba(255, 255, 255, 0.05)',
      cursor: 'not-allowed'
    };
  } else if (isReservedByMe) {
    buttonText = 'Reserved ✓';
    buttonDisabled = true;
    buttonStyle = {
      backgroundColor: 'rgba(59, 130, 246, 0.15)',
      color: 'var(--color-cyan)',
      border: '1px solid rgba(59, 130, 246, 0.3)',
      cursor: 'not-allowed'
    };
  } else if (isReservedByOther) {
    buttonText = 'Unavailable';
    buttonDisabled = true;
    buttonStyle = {
      backgroundColor: 'rgba(255,255,255,0.02)',
      color: 'var(--text-muted)',
      border: '1px solid rgba(255, 255, 255, 0.05)',
      cursor: 'not-allowed'
    };
  }

  return (
    <tr 
      style={{
        borderBottom: '1px solid var(--border-glass)',
        transition: 'background-color 0.2s',
      }}
      className="table-row-hover"
      onMouseOver={(e) => {
        if (!isSold) e.currentTarget.style.backgroundColor = 'rgba(255, 255, 255, 0.02)';
      }}
      onMouseOut={(e) => {
        e.currentTarget.style.backgroundColor = 'transparent';
      }}
    >
      {/* Category */}
      <td style={{ padding: '16px 20px', display: 'flex', alignItems: 'center', gap: '8px' }}>
        {getCategoryIcon(listing.category)}
        <span style={{ fontSize: '0.9rem', textTransform: 'capitalize', color: 'var(--text-secondary)', fontWeight: '500' }}>
          {listing.category}
        </span>
      </td>

      {/* Item Title */}
      <td style={{ padding: '16px 20px' }}>
        <div style={{ fontWeight: '600', color: 'var(--text-primary)', fontSize: '0.95rem' }}>{listing.title}</div>
        <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)', marginTop: '2px' }}>ID: {listing.id}</div>
      </td>

      {/* Store */}
      <td style={{ padding: '16px 20px' }}>
        <div style={{ fontSize: '0.9rem', color: 'var(--text-secondary)', fontWeight: '500' }}>{listing.store.name}</div>
        <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)', marginTop: '2px' }}>
          {listing.store.latitude !== null && listing.store.longitude !== null && listing.store.latitude !== undefined && listing.store.longitude !== undefined 
            ? `Coords: ${Number(listing.store.latitude).toFixed(4)}, ${Number(listing.store.longitude).toFixed(4)}` 
            : 'N/A'}
        </div>
      </td>

      {/* Price */}
      <td style={{ padding: '16px 20px', fontSize: '1.05rem', fontWeight: '700', color: 'var(--text-primary)' }}>
        {formatPrice(listing.price_cents)}
      </td>

      {/* Status */}
      <td style={{ padding: '16px 20px' }}>
        {statusBadge}
      </td>

      {/* Action Reserve */}
      <td style={{ padding: '16px 20px', textAlign: 'right' }}>
        <button
          onClick={() => !buttonDisabled && onReserve(listing)}
          disabled={buttonDisabled}
          aria-label={buttonDisabled ? `${listing.title} - ${buttonText}` : `Reserve ${listing.title} for ${formatPrice(listing.price_cents)}`}
          style={{
            padding: '10px 18px',
            fontSize: '0.85rem',
            letterSpacing: '0.01em',
            ...buttonStyle
          }}
          className={!buttonDisabled ? 'primary-button-glow' : ''}
          onMouseOver={(e) => {
            if (!buttonDisabled) {
              e.currentTarget.style.backgroundColor = 'var(--color-cyan-hover)';
              e.currentTarget.style.transform = 'translateY(-1px)';
            }
          }}
          onMouseOut={(e) => {
            if (!buttonDisabled) {
              e.currentTarget.style.backgroundColor = 'var(--color-cyan)';
              e.currentTarget.style.transform = 'none';
            }
          }}
        >
          {buttonText}
        </button>
      </td>
    </tr>
  );
};
export default ListingRow;
