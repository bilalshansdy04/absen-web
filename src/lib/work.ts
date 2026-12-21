import { NextResponse } from "next/server";

export function problem(error: string, status = 400) {
  return NextResponse.json({error}, {status});
}
export function dayValid(day: unknown): day is string {
  if(typeof day !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(day)) return false;
  const date = new Date(day);
  return Number.isFinite(+date) && date.toISOString().slice(0,10) === day;
}
export function range(first:string,last:string) {
  if(!dayValid(first)||!dayValid(last)||last<first)return [];
  const count=(Date.parse(last)-Date.parse(first))/86400000+1;
  if(count>366)return [];
  return Array.from({length:count},(_,i)=>new Date(Date.parse(first)+i*86400000).toISOString().slice(0,10));
}
export function at(day:string,clock:unknown) {
  if(!dayValid(day)||typeof clock!=="string"||!/^([01]\d|2[0-3]):[0-5]\d$/.test(clock))return null;
  const date=clock<"04:00"?new Date(Date.parse(day)+86400000).toISOString().slice(0,10):day;
  return date+"T"+clock+":00+07:00";
}
export function lateMinutes(day:string,start:string,grace:number,actual:string){
  const expected=at(day,start);
  if(!expected)return null;
  return Math.max(0,Math.ceil((Date.parse(actual)-Date.parse(expected))/60000)-grace);
}
export const disabled = () => problem("Fitur dinonaktifkan oleh admin.",403);
