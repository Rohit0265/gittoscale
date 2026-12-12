export function Brand() {
  return <span className="gts-brand">
    <svg viewBox="0 0 36 36" aria-hidden="true">
      {[14,7,0].map((y,i) => <path key={y} transform={`translate(0 ${y})`}
        d="M2 11Q0 10 2 8.8L16.5 1Q18 .2 19.5 1L34 8.8Q36 10 34 11.3L19.5 19Q18 19.8 16.5 19Z"
        fill={['#3730b9','#5554ed','#8186ff'][i]}/>)}
      <path d="M9 10 18 5.4 27 10 18 14.7Z" fill="white"/>
    </svg>
    GitToScale
  </span>;
}
