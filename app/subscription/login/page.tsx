import type { Metadata } from "next";
import Login from "@/app/login/page";

export const metadata: Metadata = { title: "Zero Degrees Club · 로그인" };

export default function ClubLoginPage() {
  return <Login />;
}
