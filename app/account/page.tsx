import { Suspense } from "react";
import AccountPage from "@/features/account/AccountPage";

export const metadata = { title: "Endigo: Your account" };

export default function Account() {
  return (
    <Suspense>
      <AccountPage />
    </Suspense>
  );
}
