import React from 'react';

/**
 * Keep disabled (false) before Google AdSense site review approval
 * so no blank ad boxes or placeholder text are rendered to visitors.
 */
const ADSENSE_SLOTS_ENABLED = false;

interface AdSlotProps {
  slotId: 'below-header' | 'between-products' | 'blog-post-end';
}

export const AdSlot: React.FC<AdSlotProps> = ({ slotId }) => {
  if (!ADSENSE_SLOTS_ENABLED) {
    return (
      <div
        data-ad-slot={slotId}
        data-ad-status="awaiting-approval"
        aria-hidden="true"
        className="hidden"
      />
    );
  }

  return (
    <div
      data-ad-slot={slotId}
      className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 my-4"
    />
  );
};
