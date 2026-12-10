import { FormPageSkeleton } from "@/components/page-skeletons";

export default function Loading() {
  return <FormPageSkeleton title="What's your name?" message="Loading" backLink={false} />;
}
