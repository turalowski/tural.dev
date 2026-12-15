import { notFound } from "next/navigation";
import { Metadata } from "next";
import { isUnlocked } from "@/app/lib/unlock";
import TargetsBoard from "@/app/components/targets/targets-board";
import "./targets.css";

export const metadata: Metadata = {
  title: "2027 Targets",
  robots: { index: false, follow: false },
};

// Private page: only served to visitors who typed /unlock on the home page,
// same as hidden posts. Progress lives in this browser's localStorage.
export default function TargetsPage() {
  if (!isUnlocked()) notFound();

  return (
    <div className="targets-page">
      <TargetsBoard />
    </div>
  );
}
