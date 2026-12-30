import { redirect } from "next/navigation";

export default function Subscriptions() {
  redirect("/subscription?step=history");
}
