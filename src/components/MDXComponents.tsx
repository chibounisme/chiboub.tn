import type { ComponentPropsWithoutRef, JSX, ReactNode } from 'react';
import Link from './Link';

type HtmlComponents = {
  [Tag in keyof JSX.IntrinsicElements]?: (
    props: ComponentPropsWithoutRef<Tag>,
  ) => ReactNode;
};

export const mdxComponents = {
  a: Link,
  pre: (props) => <pre tabIndex={0} {...props} />,
  table: (props) => (
    <div
      className="my-6 overflow-x-auto"
      role="region"
      aria-label="Scrollable table"
      tabIndex={0}
    >
      <table {...props} />
    </div>
  ),
  img: ({ alt = '', loading = 'lazy', ...props }) => (
    <img alt={alt} loading={loading} {...props} />
  ),
} satisfies HtmlComponents;
