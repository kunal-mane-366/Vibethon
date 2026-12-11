import { StaffShell } from "@/components/StaffShell";

export default function ManagerLayout({ children }: { children: React.ReactNode }) {
  return <StaffShell>{children}</StaffShell>;
}
