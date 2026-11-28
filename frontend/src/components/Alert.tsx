export default function Alert({
  type,
  children,
}: {
  type: "error" | "success";
  children: React.ReactNode;
}) {
  const colors =
    type === "error"
      ? "border-red-200 bg-red-50 text-red-800"
      : "border-green-200 bg-green-50 text-green-800";
  return (
    <div
      role={type === "error" ? "alert" : "status"}
      className={`rounded-md border px-4 py-3 text-sm ${colors}`}
    >
      {children}
    </div>
  );
}
