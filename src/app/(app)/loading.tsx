import { SkeletonList } from "@/components/ui/StateViews";

export default function AppLoading() {
  return (
    <div className="space-y-6">
      <div className="h-8 w-48 rounded-xl bg-[var(--bg-elevated)] animate-pulse" />
      <SkeletonList count={4} />
    </div>
  );
}
