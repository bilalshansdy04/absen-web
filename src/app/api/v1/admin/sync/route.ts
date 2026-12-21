import { NextRequest,NextResponse } from "next/server";
import {requireRole,WEB_ADMIN_ROLES} from "@/lib/auth";
import {settle} from "@/lib/offline";

export async function POST(req:NextRequest){
 const auth=await requireRole(req,WEB_ADMIN_ROLES);
 if("error" in auth)return auth.error;
 const body=await req.json().catch(()=>null);
 if(typeof body?.id!=="string"||typeof body.accept!=="boolean")return NextResponse.json({error:"Pilihan tidak valid."},{status:400});
 const ok=await settle(body.id,{accept:body.accept,reviewer:auth.user.employee_code});
 return ok?NextResponse.json({ok}):NextResponse.json({error:"Data sudah diproses atau masih bentrok. Periksa log kehadiran."},{status:409});
}
