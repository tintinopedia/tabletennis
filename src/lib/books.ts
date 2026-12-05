"use client";
import { useEffect, useMemo, useState } from "react";
import { subscribe } from "./store";

export const BOOK_STATUSES = [
  ["read", "Read"],
  ["reading", "Currently Reading"],
  ["pipeline", "In Pipeline"],
] as const;
export type BookStatus = (typeof BOOK_STATUSES)[number][0];

export type Book = {
  id: string;
  title: string;
  author: string;
  link?: string; // store link (Amazon, Flipkart, ...)
  status: BookStatus;
  imageId?: string; // front cover in images/{id}
  createdAt: number;
  updatedAt?: number;
};

/** All books, newest first. Public read. */
export function useBooks() {
  const [rows, setRows] = useState<Book[] | null>(null);
  useEffect(() => subscribe<Book>("books", setRows), []);
  return useMemo(() => (rows ? [...rows].sort((a, b) => (b.updatedAt ?? b.createdAt) - (a.updatedAt ?? a.createdAt)) : null), [rows]);
}
