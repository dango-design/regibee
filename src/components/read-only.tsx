// Shows its children as they are, but nobody can click, type in or tab to
// anything inside, when `on`. The support pages use it to show a manager's
// own page without letting the support team change anything from it. See
// "Support view" in CLAUDE.md.
//
// It uses the HTML `inert` attribute, so the content looks the same.

export function ReadOnly({
  on,
  children,
  className,
}: {
  on: boolean | undefined;
  children: React.ReactNode;
  className?: string;
}) {
  if (!on) return className ? <div className={className}>{children}</div> : <>{children}</>;
  return (
    <div inert className={className}>
      {children}
    </div>
  );
}
