import { Link } from 'react-router';

/** Numbers side by side on one surface. A number with a link opens the list it counts. @param figures [label, value, to?][] */
export const Figures = ({ figures }) => (
  <dl className="figures">
    {figures.map(([label, value, to]) => <div key={label}><dt>{label}</dt><dd>{to ? <Count to={to}>{value}</Count> : value}</dd></div>)}
  </dl>
);

/** There is nothing to open behind a zero. */
export const Count = ({ to, children }) => (children === 0 ? 0 : <Link to={to}>{children}</Link>);
