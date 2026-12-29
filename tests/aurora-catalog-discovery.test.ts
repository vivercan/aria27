import { describe, expect, it, vi } from "vitest";
import { discoverCatalogItem, type LegalCatalogPage } from "./e2e/aurora-catalog-discovery";

type Item = { id: string; target?: boolean };
const rows = (prefix: string, count = 36): Item[] => Array.from({ length: count }, (_, index) => ({ id: prefix + index }));
const matches = (item: Item) => item.target === true;

describe("bounded legal catalog discovery for browser acceptance", () => {
 it("finds the target on a later page using the server next cursor", async () => {
  const target = { id: "archived-target", target: true };
  const first: LegalCatalogPage<Item> = { items: rows("first-"), total: 73, next: 36 };
  const fetchPage = vi.fn(async (offset: number): Promise<LegalCatalogPage<Item>> =>
   offset === 36 ? { items: rows("second-"), total: 73, next: 72 } : { items: [target], total: 73, next: null });
  await expect(discoverCatalogItem(first, matches, fetchPage)).resolves.toEqual({
   item: target, pages: 3, inspected: 73, last_offset: 72, total: 73,
  });
  expect(fetchPage.mock.calls.map(([offset]) => offset)).toEqual([36, 72]);
 });
 it("reuses the supplied first page and stops as soon as the target exists", async () => {
  const target = { id: "first-target", target: true }, fetchPage = vi.fn();
  await expect(discoverCatalogItem({ items: [target], total: 37, next: 36 }, matches, fetchPage)).resolves.toMatchObject({
   item: target, pages: 1, inspected: 1, last_offset: 0,
  });
  expect(fetchPage).not.toHaveBeenCalled();
 });
 it("reports a genuinely exhausted catalog without inventing a target", async () => {
  const fetchPage = vi.fn(async (): Promise<LegalCatalogPage<Item>> => ({ items: [], total: 36, next: null }));
  await expect(discoverCatalogItem({ items: rows("first-"), total: 37, next: 36 }, matches, fetchPage)).resolves.toEqual({
   item: null, pages: 2, inspected: 36, last_offset: 36, total: 36,
  });
  expect(fetchPage).toHaveBeenCalledTimes(1);expect(fetchPage).toHaveBeenCalledWith(36);
 });
 it.each([0, -36, 1.5, 100001])("rejects invalid initial cursor %s without another request", async next => {
  const fetchPage = vi.fn();
  await expect(discoverCatalogItem({ items: [], total: 50, next }, matches, fetchPage)).rejects.toThrow("Invalid or repeated");
  expect(fetchPage).not.toHaveBeenCalled();
 });
 it("rejects a repeated cursor in the second page", async () => {
  const fetchPage = vi.fn(async (): Promise<LegalCatalogPage<Item>> => ({ items: [], total: 100, next: 36 }));
  await expect(discoverCatalogItem({ items: rows("first-"), total: 100, next: 36 }, matches, fetchPage)).rejects.toThrow("Invalid or repeated");
  expect(fetchPage).toHaveBeenCalledTimes(1);
 });
 it("stops at the explicit bound even if more pages are advertised", async () => {
  const fetchPage = vi.fn(async (): Promise<LegalCatalogPage<Item>> => ({ items: rows("second-"), total: 1000, next: 72 }));
  await expect(discoverCatalogItem({ items: rows("first-"), total: 1000, next: 36 }, matches, fetchPage, 2)).rejects.toThrow("exceeded its page bound");
  expect(fetchPage).toHaveBeenCalledTimes(1);expect(fetchPage).toHaveBeenCalledWith(36);
 });
 it("propagates an API read failure instead of reporting no manual", async () => {
  const fetchPage = vi.fn(async (): Promise<LegalCatalogPage<Item>> => { throw new Error("catalog request failed"); });
  await expect(discoverCatalogItem({ items: rows("first-"), total: 37, next: 36 }, matches, fetchPage)).rejects.toThrow("catalog request failed");
 });
 it("rejects a page outside the real endpoint's 36-row contract", async () => {
  await expect(discoverCatalogItem({ items: rows("oversized-", 37), total: 37, next: null }, matches, vi.fn())).rejects.toThrow("Invalid legal catalog page");
 });
});
