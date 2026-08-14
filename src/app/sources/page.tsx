import { redirect } from "next/navigation";

// Source management moved into Backstage (/admin), behind Google sign-in.
export default function SourcesPage() {
  redirect("/admin");
}
