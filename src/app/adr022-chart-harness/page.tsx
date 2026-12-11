import { notFound } from "next/navigation";
import Adr022ChartHarnessClient from "./client";

export default function Adr022ChartHarnessPage() {
  if (process.env.NODE_ENV !== "development") notFound();
  return <Adr022ChartHarnessClient />;
}
