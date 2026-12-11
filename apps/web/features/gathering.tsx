// The three faces share a single outline treatment and use only brand colors.
export function Gathering() {
  return (
    <svg viewBox="0 0 400 300" aria-hidden="true" className="friends" fill="none">
      <g stroke="var(--ink)" strokeWidth="2" opacity=".28">
        <circle cx="205" cy="165" r="142" />
        <circle cx="205" cy="165" r="122" />
      </g>
      <g strokeWidth="8" strokeLinecap="round" stroke="var(--background-fixed)">
        <g transform="rotate(-14 117 187)">
          <rect x="38" y="105" width="148" height="158" rx="52" fill="var(--rewards)" />
          <path d="M94 164v13m44-13v13m-44 27q23 27 46-3" />
        </g>
        <g transform="rotate(14 280 175)">
          <path fill="var(--rooms)" d="M210 241V119a73 73 0 01146 0v122l-34-17-38 17-37-17z" />
          <path d="M247 120q8-14 16 0m27 0q8-14 16 0m-35 21q10 14 20 0" />
        </g>
        <g transform="rotate(6 210 222)">
          <circle cx="211" cy="222" r="77" fill="var(--dating)" />
          <path d="M183 209v9m43-9v9m-42 21q20 31 45-2" />
        </g>
      </g>
      <path
        d="M159 20l8 24 23 8-23 8-8 23-8-23-24-8 24-8zM365 222l6 17 17 6-17 6-6 17-6-17-17-6 17-6z"
        fill="var(--ink)"
      />
      <path
        d="M46 88 30 74m39 1-5-20m-38 59L9 110"
        stroke="var(--rooms)"
        strokeWidth="7"
        strokeLinecap="round"
      />
    </svg>
  );
}
