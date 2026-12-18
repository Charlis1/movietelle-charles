export function ReviewSection({
  title,
  onEdit,
  children,
}: {
  title: string;
  onEdit: () => void;
  children: React.ReactNode;
}) {
  return (
    <section className="rounded-control border border-line">
      <div className="flex items-center justify-between border-b border-line bg-canvas/50 px-4 py-2.5">
        <p className="text-xs font-semibold text-ink">{title}</p>
        <button
          type="button"
          onClick={onEdit}
          className="text-[11px] font-medium text-primary hover:underline"
        >
          Edit
        </button>
      </div>
      <div className="px-4">{children}</div>
    </section>
  );
}
