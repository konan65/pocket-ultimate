import React from 'react';

interface GiorgioProps {
  /** 'head' for the message bubble, 'scene' for the dialogs: half length, on the beach */
  variant: 'head' | 'scene';
  className?: string;
}

/** Portrait of Giorgio, one of the creators of Pocket Ultimate, painted from a photo of him, in team colours. */
export const Giorgio: React.FC<GiorgioProps> = ({ variant, className = '' }) =>
  variant === 'head' ? (
    <img src="./tutorial/giorgio-head.webp" alt="" width={240} height={267} className={className} />
  ) : (
    <div
      className={`relative flex justify-center overflow-hidden bg-[linear-gradient(#9bd4ee_0_52%,#3b9cc4_52%_74%,#ecd09c_74%)] ${className}`}
    >
      <img
        src="./tutorial/giorgio.webp"
        alt="Giorgio con il disco in mano"
        width={596}
        height={640}
        className="h-full w-auto"
      />
      <img
        src="./teams/cotarica-grandes/logo.png"
        alt="Logo Cotarica"
        className="absolute top-2 left-2 h-14 w-14 rounded-lg low:h-10 low:w-10"
      />
    </div>
  );
