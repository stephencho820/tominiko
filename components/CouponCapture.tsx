"use client";
import {useEffect} from "react";
import {usePathname} from "next/navigation";
export function CouponCapture(){const pathname=usePathname();useEffect(()=>{try{const code=new URLSearchParams(location.search).get("coupon")?.trim().toUpperCase();if(code&&/^[A-Z0-9_-]{3,40}$/.test(code))sessionStorage.setItem("casa-season-coupon",code);}catch{}},[pathname]);return null;}
