// Hanya tampil kalau server print tidak terjangkau (lihat /api/print/open).
import PrintOffline from "@/components/PrintOffline";
import { PageHeader } from "@/components/ui";

export default function PrintPage() {
  return (
    <>
      <PageHeader title="Print" />
      <PrintOffline />
    </>
  );
}
