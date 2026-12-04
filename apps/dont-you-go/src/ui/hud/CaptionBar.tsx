/** Always on while a gameplay screen shows (Requirement 19.1). Text comes from the GDD §5.6 captions. */
export function CaptionBar({ caption }: { caption: string | null }) {
  return (
    <div className="dyg-captionbar">
      {caption && <span>{caption}</span>}
    </div>
  );
}
