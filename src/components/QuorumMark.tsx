/**
 * The quorum mark: two paired ticks, the second one ghosted — 2-of-2
 * agreement, drawn wherever "verified" literally means the quorum met.
 */
export default function QuorumMark() {
  return (
    <svg width="13" height="11" viewBox="0 0 13 12" fill="none" aria-hidden="true">
      <path
        d="M1 6.6 3.4 9 8.6 3"
        stroke="currentColor"
        strokeWidth="1.6"
        strokeLinecap="round"
        strokeLinejoin="round"
        opacity="0.4"
      />
      <path
        d="M4 6.6 6.4 9 11.6 3"
        stroke="currentColor"
        strokeWidth="1.6"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}
