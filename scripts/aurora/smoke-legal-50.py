#!/usr/bin/env python3
"""Authenticated legal-library QA. Reuses smoke-50 Client/Result; no OCR/LLM/deletions.
Credentials are read only from a private file. Reports contain IDs/status/counts, never API bodies.
This script does not create official documents. Only preferences and internal QA reviews change.
"""
from __future__ import annotations
import argparse
import hashlib
import http.cookiejar
import importlib.util
import json
import re
import sys
import time
import urllib.error
import urllib.parse
import urllib.request
from datetime import datetime, timezone
from pathlib import Path

_spec=importlib.util.spec_from_file_location("aurora_smoke_50",Path(__file__).with_name("smoke-50.py"))
assert _spec and _spec.loader
common=importlib.util.module_from_spec(_spec);sys.modules[_spec.name]=common;_spec.loader.exec_module(common)
Client,Result,Smoke,CheckFailure,require=common.Client,common.Result,common.Smoke,common.CheckFailure,common.require
FILE_LIMIT=52*1024*1024

class NoRedirect(urllib.request.HTTPRedirectHandler):
 def redirect_request(self,req,fp,code,msg,headers,newurl):
  return None

def signed_original_url(url:str,digest:str)->str:
 """Allow only the exact content-addressed signed Supabase object returned by Aurora."""
 parsed=urllib.parse.urlsplit(url)
 require(bool(re.fullmatch(r"[a-f0-9]{64}",digest)),"invalid_expected_hash")
 require(parsed.scheme=="https" and not parsed.username and not parsed.password and parsed.port in (None,443),"signed_url_scheme_or_credentials")
 require(bool(re.fullmatch(r"[a-z0-9-]+\.supabase\.co",parsed.hostname or "")),"signed_url_host_not_allowed")
 expected=f"/storage/v1/object/sign/legal-raw/originals/{digest[:2]}/{digest}"
 require(parsed.path in (expected+".pdf",expected+".docx"),"signed_url_object_mismatch")
 query=urllib.parse.parse_qs(parsed.query)
 require(len(query.get("token",[]))==1 and bool(query["token"][0]) and not parsed.fragment,"signed_url_token_missing")
 return url

def read_response(opener,request,limit=FILE_LIMIT)->Result:
 started=time.monotonic()
 try:response=opener.open(request,timeout=90)
 except urllib.error.HTTPError as error:response=error
 with response:
  content=response.read(limit+1);require(len(content)<=limit,"original_size_limit")
  return Result(response.status,content,{k.lower():v for k,v in response.headers.items()},round((time.monotonic()-started)*1000))

def fetch_signed(url:str,digest:str)->Result:
 # A fresh opener has no CookieJar, Authorization or Origin from the Aurora session.
 validated=signed_original_url(url,digest)
 request=urllib.request.Request(validated,headers={"Accept":"application/octet-stream","User-Agent":"Aurora-Legal-QA/1"},method="GET")
 result=read_response(urllib.request.build_opener(NoRedirect()),request)
 require(result.status==200,"signed_original_http_status")
 require(hashlib.sha256(result.body).hexdigest()==digest,"signed_original_hash_mismatch")
 return result

def download_original(client:Client,path:str,digest:str)->Result:
 require(bool(re.fullmatch(r"/api/aurora/legal/download\?kind=(document|source)&id=[a-f0-9-]{36}",path)),"download_path_not_allowed")
 delay=client.next_request-time.monotonic()
 if delay>0:time.sleep(delay)
 started=time.monotonic();client.next_request=started+1
 request=urllib.request.Request(client.origin+path,headers={"Origin":client.origin,"Accept":"application/octet-stream","User-Agent":"Aurora-Legal-QA/1"},method="GET")
 opener=urllib.request.build_opener(urllib.request.HTTPCookieProcessor(client.cookies),NoRedirect())
 first=read_response(opener,request);client.last_result=(first.status,first.elapsed_ms,started)
 require("private" in first.headers.get("cache-control","") and "no-store" in first.headers.get("cache-control",""),"original_private_cache_missing")
 require(first.headers.get("x-content-sha256")==digest,"original_recorded_hash_mismatch")
 if first.status==302:return fetch_signed(first.headers.get("location",""),digest)
 require(first.status==200,"original_http_status")
 require(hashlib.sha256(first.body).hexdigest()==digest,"original_hash_mismatch")
 return first

def query(mode:str,**values)->str:
 return "/api/aurora/legal/workbench?"+urllib.parse.urlencode({"mode":mode,**values})

def legal(**values)->str:return "/api/aurora/legal?"+urllib.parse.urlencode(values)


HIDALGO_FAMILY="family:mx-hid-trabajadores-servicio-decreto-45-1987"
DOCUMENT_IDENTITY_FIELDS=("id","title","jurisdiction","source_url","content_hash","fetched_at","last_amendment","effective_date","review_status","notes","media_type","ocr","published_date","institution","document_type")
MAX_COMPARISON_BLOCKS=4

def document_family(row):
 key=row.get("family_key")
 return key if isinstance(key,str) and key else "source:"+str(row.get("source_url",""))

def identity_snapshot(document):
 return {field:document.get(field) for field in DOCUMENT_IDENTITY_FIELDS}

def json_digest(value):
 return hashlib.sha256(json.dumps(value,sort_keys=True,separators=(",",":"),ensure_ascii=False).encode("utf-8")).hexdigest()

def comparison_summary(body,left,right,block):
 require(body.get("block")==block and type(body.get("blocks")) is int and body["blocks"]>=1,"literal_comparison_block_contract")
 for key,document in (("left",left),("right",right)):
  require(all(body.get(key,{}).get(field)==document.get(field) for field in ("id","source_url","content_hash")),"literal_comparison_identity_mismatch")
 parts=body.get("parts",[])
 require(isinstance(parts,list) and all(p.get("kind") in ("same","added","removed") and isinstance(p.get("text"),str) for p in parts),"literal_comparison_contract")
 require(sum(len(p["text"]) for p in parts)<=120000,"literal_comparison_not_bounded")
 changed=[{"block":block,"part":index,"kind":part["kind"],"characters":len(part["text"]),"sha256":hashlib.sha256(part["text"].encode("utf-8")).hexdigest()} for index,part in enumerate(parts) if part["kind"]!="same"]
 return {"block":block,"parts":len(parts),"changed_parts":len(changed),"changed_characters":sum(p["characters"] for p in changed),"recorded_changed_fragments":changed[:20],"fragments_record_truncated":len(changed)>20,
  "left_text_sha256":hashlib.sha256("".join(p["text"] for p in parts if p["kind"]!="added").encode("utf-8")).hexdigest(),
  "right_text_sha256":hashlib.sha256("".join(p["text"] for p in parts if p["kind"]!="removed").encode("utf-8")).hexdigest()}

def verify_existing_family(smoke):
 candidates=list(smoke.catalog)
 if not any(document_family(row)==HIDALGO_FAMILY and int(row.get("family_count",1))>1 for row in candidates):
  # The general catalog sample is bounded; find the known real family independently of title sort.
  candidates.extend(smoke.get("admin",legal(mode="documents",jurisdiction="MX-HID")).get("items",[]))
 eligible=[row for row in candidates if int(row.get("family_count",1))>1]
 chosen=next((row for row in eligible if document_family(row)==HIDALGO_FAMILY),eligible[0] if eligible else smoke.items["document"])
 key=document_family(chosen)
 listing=smoke.get("admin",query("versions",id=chosen["id"]));rows=listing.get("items",[])
 require(any(row["id"]==chosen["id"] for row in rows),"version_list_missing_original")
 require(all(document_family(row)==key for row in rows),"version_family_key_mismatch")
 require(document_family(listing.get("document",{}))==key,"version_document_family_mismatch")
 require(listing.get("total")==chosen.get("family_count",1),"catalog_and_version_count_disagree")
 if len(rows)<2:return {"result":"blocked","dependencies":["two_existing_versions_same_document_family"],"status":200,"versions":len(rows)}
 pair=rows[:2];before=[];originals=[]
 for row in pair:
  document=smoke.get("admin",legal(mode="document",id=row["id"]))["document"]
  require(document_family(document)==key,"document_family_changed_before_comparison")
  before.append(document)
  original=download_original(smoke.clients["viewer"],"/api/aurora/legal/download?kind=document&id="+row["id"],document["content_hash"])
  originals.append({"id":row["id"],"source_url":document["source_url"],"expected_sha256":document["content_hash"],"before_sha256":hashlib.sha256(original.body).hexdigest(),"before_bytes":len(original.body),"metadata_before_sha256":json_digest(identity_snapshot(document))})
 first=smoke.get("admin",query("compare",id=pair[0]["id"],other=pair[1]["id"],block=0))
 total=first.get("blocks");require(type(total) is int and total>=1,"literal_comparison_blocks_missing")
 summaries=[comparison_summary(first,before[0],before[1],0)]
 for block in range(1,min(total,MAX_COMPARISON_BLOCKS)):
  body=smoke.get("admin",query("compare",id=pair[0]["id"],other=pair[1]["id"],block=block))
  require(body.get("blocks")==total,"literal_comparison_length_changed")
  summaries.append(comparison_summary(body,before[0],before[1],block))
 for index,document in enumerate(before):
  fresh=smoke.get("admin",legal(mode="document",id=document["id"]))["document"]
  require(identity_snapshot(fresh)==identity_snapshot(document),"official_document_metadata_mutated_by_comparison")
  require(document_family(fresh)==key,"document_family_changed_after_comparison")
  original=download_original(smoke.clients["viewer"],"/api/aurora/legal/download?kind=document&id="+document["id"],document["content_hash"])
  after_hash=hashlib.sha256(original.body).hexdigest()
  require(after_hash==originals[index]["before_sha256"] and len(original.body)==originals[index]["before_bytes"],"official_original_changed_during_comparison")
  originals[index].update({"after_sha256":after_hash,"after_bytes":len(original.body),"metadata_after_sha256":json_digest(identity_snapshot(fresh)),"review_status_unchanged":fresh["review_status"]==document["review_status"]})
 for summary in summaries:
  again=smoke.get("admin",query("compare",id=pair[0]["id"],other=pair[1]["id"],block=summary["block"]))
  require(again.get("blocks")==total and comparison_summary(again,before[0],before[1],summary["block"])==summary,"literal_text_changed_during_comparison")
 anonymous=Client(smoke.origin)
 denied_versions=anonymous.request("GET",query("versions",id=pair[0]["id"]))
 denied_compare=anonymous.request("GET",query("compare",id=pair[0]["id"],other=pair[1]["id"]))
 require(denied_versions.status==401 and denied_compare.status==401,"anonymous_family_accessible")
 changed=sum(summary["changed_parts"] for summary in summaries)
 if key==HIDALGO_FAMILY:
  require(len({row["source_url"] for row in pair})==2,"hidalgo_family_distinct_sources_missing")
  require(changed>0,"hidalgo_literal_changes_not_detected")
 smoke.report["ids"]["comparison_documents"]=[row["id"] for row in pair]
 result={"status":200,"family_key":key,"ids":[row["id"] for row in pair],"family_count":listing["total"],"different_source_urls":len({row["source_url"] for row in pair})>1,
  "blocks":total,"blocks_checked":len(summaries),"changed_parts":changed,"fragments":summaries,"originals":originals,"originals_and_review_unchanged":True,"literal_text_unchanged_by_comparison":True,
  "anonymous_versions_status":denied_versions.status,"anonymous_comparison_status":denied_compare.status,"scope":"literal documentary comparison; no legal interpretation"}
 if total>MAX_COMPARISON_BLOCKS:result.update({"result":"blocked","dependencies":["family_above_bounded_comparison_limit"]})
 return result

class LegalSmoke(Smoke):
 def __init__(self,config,report_path):
  super().__init__(config,report_path)
  require(all(re.fullmatch(r"qa50_[a-z0-9._-]+",self.users[r]["username"],re.I) for r in common.ROLES),"qa50_accounts_required")
  self.report["scope"]="real_authenticated_QA_API_not_browser_or_physical_device"
  self.report["official_documents_created"]=0
  self.favorite_restore=[];self.review_restore=None;self.catalog=[];self.overview={}
  self.scheduled_original_ids=config.get("scheduled_original_ids",[])
  require(isinstance(self.scheduled_original_ids,list) and len(self.scheduled_original_ids)<=4 and all(re.fullmatch(r"[a-f0-9-]{36}",v) for v in self.scheduled_original_ids),"scheduled_original_ids_invalid")
 def login(self,role):
  result=super().login(role)
  if role in ("admin","foreign"):
   accounts=self.clients[role].request("GET","/api/aurora/accounts").json()
   workspace=next((w for w in accounts.get("workspaces",[]) if w.get("id")==self.users[role]["workspace_id"]),{})
   if not re.match(r"^QA AURORA 50(?: |$)",str(workspace.get("name",""))):
    self.authenticated.discard(role);raise CheckFailure("qa_workspace_name_required")
  return result
 def get(self,role,path):
  response=self.clients[role].request("GET",path);require(response.status==200,"legal_read_http_status")
  require("no-store" in response.headers.get("cache-control","") and "private" in response.headers.get("cache-control",""),"legal_private_cache_missing")
  return response.json()
 def favorites(self,role):
  ids=set();offset=0;total=0
  for _ in range(14):
   body=self.get(role,"/api/aurora/legal/favorites?offset="+str(offset));total=body.get("total",0)
   for item in body.get("items",[]):require(item["id"] not in ids,"duplicate_favorite");ids.add(item["id"])
   if body.get("next") is None:break
   offset=body["next"]
  require(len(ids)==total,"favorite_pagination_count")
  return ids
 def set_favorite(self,role,enabled):
  result=self.clients[role].request("POST","/api/aurora/legal/favorites",{"document_id":self.items["document"]["id"],"favorite":enabled})
  require(result.status==200,"favorite_write_http_status")
  return result
 def run(self):
  for role in common.ROLES:self.check(("session_" if self.session_mode else "login_")+role,lambda r=role:self.login(r))
  admin=self.clients["admin"]
  def overview():
   self.overview=self.get("admin",query("overview"));bootstrap=self.get("admin",query("bootstrap"));health=self.get("admin","/api/aurora/health")
   require(all(isinstance(self.overview.get(k),list) for k in ("runs","sources","events","daily")),"overview_contract_missing")
   require(all(isinstance(bootstrap.get(k),list) for k in ("institutions","types","favorites")),"bootstrap_contract_missing")
   counts=[bootstrap.get("documents"),bootstrap.get("ocr"),health.get("library",{}).get("sources")]
   require(all(type(value) is int and value>=0 for value in counts),"library_counts_unavailable")
   require(bootstrap["documents"]==health.get("library",{}).get("documents"),"library_document_counts_disagree")
   for row in self.overview["daily"]:require(all(int(row[k])>=0 for k in ("incorporated","originals_saved","unchanged","retries","blocked")),"daily_counts_invalid")
   return {"status":200,"archived_documents":bootstrap.get("documents"),"registered_sources":health.get("library",{}).get("sources"),"ocr_documents":bootstrap.get("ocr"),"monitored_sources":self.overview.get("total"),"daily_rows":len(self.overview["daily"]),"scheduled_observed":bool(health.get("library",{}).get("scheduled_observed"))}
  self.check("overview_daily_and_distinct_counts",overview,("admin",))
  def source_categories():
   counts={}
   for category,flag in (("extraction","pending_extraction"),("quality","pending_quality")):
    body=self.get("admin",query("overview",source_filter=category));rows=body.get("sources",[])
    require(all(row.get(flag) is True for row in rows),"source_filter_mixes_categories")
    require(isinstance(body.get("total"),int) and body["total"]>=len(rows),"source_filter_count_invalid")
    counts[category]=body["total"]
   return {"status":200,"counts":counts}
  self.check("source_extraction_and_quality_are_separate",source_categories,("admin",))

  def coverage():
   body=self.get("admin",query("coverage"));rows=body.get("items",[]);require(len(rows)==32 and len({r["code"] for r in rows})==32,"coverage_must_have_32_entities")
   require(all(all(int(r[k])>=0 for k in ("documents","ocr","registered_sources")) for r in rows),"coverage_counts_invalid")
   return {"status":200,"entities":32,"entities_with_originals":sum(int(r["documents"])>0 for r in rows),"entities_with_registered_sources":sum(int(r["registered_sources"])>0 for r in rows)}
  self.check("coverage_32_entities",coverage,("admin",))
  def catalog():
   offset=0
   for _ in range(6):
    body=self.get("admin",legal(mode="documents",offset=offset));self.catalog.extend(body.get("items",[]))
    if body.get("next") is None:break
    offset=body["next"]
   chosen=next((r for r in self.catalog if r.get("media_type")=="application/pdf" and r.get("jurisdiction")=="MX"),None)
   require(bool(chosen),"federal_archived_pdf_required");self.items["document"]=chosen;self.report["ids"]["legal_document"]=chosen["id"]
   return {"status":200,"catalog_sample":len(self.catalog),"id":chosen["id"]}
  self.check("catalog_select_existing_original",catalog,("admin",))
  def filters():
   d=self.items["document"];body=self.get("admin",legal(mode="documents",institution=d["institution"],document_type=d["document_type"],jurisdiction="MX"))
   require(d["id"] in {r["id"] for r in body["items"]},"combined_filters_lost_document")
   require(all(r["institution"]==d["institution"] and r["document_type"]==d["document_type"] and r["jurisdiction"]=="MX" for r in body["items"]),"combined_filters_incorrect")
   counts={}
   for sort,column in (("publication","published_date"),("incorporation","fetched_at")):
    ordered=self.get("admin",legal(mode="documents",sort=sort))["items"];values=[r[column] for r in ordered if r.get(column)];require(values==sorted(values,reverse=True),"document_sort_incorrect");counts[sort+"_known_dates"]=len(values)
   return {"status":200,"filtered_count":body.get("total"),**counts}
  self.check("combined_filters_and_available_date_order",filters,("admin","document"))
  for term in ("PTU","LFT vacaciones"):
   def search(q=term):
    body=self.get("admin",legal(mode="search",q=q));rows=body.get("items",[]);require(0<len(rows)<=36,"search_empty_or_unbounded")
    marked=sum("⟦" in str(r.get("excerpt","")) and "⟧" in str(r.get("excerpt","")) for r in rows);require(marked>0,"matching_excerpt_markers_missing")
    require(all(len(str(r.get("excerpt","")))<10000 for r in rows),"excerpt_not_bounded")
    article=next((r for r in rows if r.get("kind")=="articulo"),None)
    if article:self.items["article"]={"id":article["record_id"]}
    return {"status":200,"items":len(rows),"matching_fragments":marked,"total":body.get("total")}
   self.check("search_"+("ptu" if term=="PTU" else "lft_and_vacations")+"_snippet_markers",search,("admin",))
  def quality():
   candidates=list(dict.fromkeys([r["last_document_id"] for r in self.overview.get("sources",[]) if r.get("last_document_id")]+[r["id"] for r in self.catalog[:6]]))[:10]
   chosen=None
   for identifier in candidates:
    body=self.get("admin",query("quality",id=identifier))
    if body.get("quality"):chosen=body;break
   if chosen is None:return {"result":"blocked","dependencies":["analyzed_document_in_bounded_sample"],"sample":len(candidates)}
   d=chosen["document"];q=chosen["quality"];require(q["source_content_hash"]==d["content_hash"],"quality_hash_not_original")
   pages=self.get("admin",query("pages",id=d["id"]));require(0<len(pages.get("items",[]))<=36,"page_navigation_empty_or_unbounded")
   require(all(isinstance(p.get("headings"),list) and len(p.get("text",""))<=500 for p in pages["items"]),"page_headings_or_snippet_contract")
   number=pages["items"][0]["page_number"];literal=self.get("admin",query("pages",id=d["id"],page=number));require(len(literal["items"])==1 and literal["items"][0]["page_number"]==number and len(literal["items"][0]["text"])<=100000,"page_literal_contract")
   return {"status":200,"id":d["id"],"pages":q["pages_count"],"flagged":len(q["flagged_pages"]),"missing_metadata":len(q["missing_metadata"]),"navigation_items":len(pages["items"])}
  self.check("quality_pages_and_headings",quality,("admin","document"))
  def invalid_comparison():
   identifier=self.items["document"]["id"]
   same=admin.request("GET",query("compare",id=identifier,other=identifier));require(same.status==400,"comparison_accepted_same_version")
   different=next((d for d in self.catalog if document_family(d)!=document_family(self.items["document"])),None)
   require(bool(different),"different_family_sample_required")
   other=admin.request("GET",query("compare",id=identifier,other=different["id"]));require(other.status==400,"comparison_accepted_different_families")
   return {"same_id_status":same.status,"different_family_status":other.status}
  self.check("comparison_rejects_same_id_and_different_family",invalid_comparison,("admin","document"))
  self.check("versions_and_existing_literal_comparison",lambda:verify_existing_family(self),("admin","viewer","document"))
  def favorites():
   identifier=self.items["document"]["id"];before={r:self.favorites(r) for r in common.ROLES}
   for role in ("admin","viewer"):
    enabled=identifier not in before[role];self.favorite_restore.append((role,not enabled));self.set_favorite(role,enabled);self.set_favorite(role,enabled)
    require((identifier in self.favorites(role))==enabled,"favorite_not_saved")
   require(self.favorites("peer")==before["peer"] and self.favorites("foreign")==before["foreign"],"favorite_leaked_to_another_principal")
   for role,enabled in self.favorite_restore:self.set_favorite(role,enabled)
   self.favorite_restore.clear()
   return {"status":200,"id":identifier,"isolated_principals":4,"idempotent_retries":2,"viewer_preference_allowed":True}
  self.check("private_favorites_and_idempotent_retry",favorites,("admin","peer","viewer","foreign","document"))
  def review():
   d=self.items["document"];identifier=d["id"];path=query("reviews",id=identifier)
   before=self.get("admin",path).get("items",[]);foreign_before=self.get("foreign",path).get("items",[])
   prior=before[0] if before else None
   require(not prior or str(prior.get("notes","")).startswith("AURORA QA "),"preexisting_review_not_synthetic")
   values={"document_id":identifier,"assigned_account_id":self.users["peer"]["id"],"responsible":self.marker,"status":"en_revision","notes":self.marker,"updated_at":prior["updated_at"] if prior else None}
   denied=self.clients["viewer"].request("POST","/api/aurora/legal/reviews",values);require(denied.status==403,"viewer_review_write_allowed")
   rejected=admin.request("POST","/api/aurora/legal/reviews",{**values,"assigned_account_id":self.users["foreign"]["id"]});require(rejected.status==409,"foreign_review_assignee_allowed")
   saved=admin.request("POST","/api/aurora/legal/reviews",values);require(saved.status==200,"review_assignment_failed");item=saved.json()["item"];self.review_restore=(identifier,prior,item)
   require(item["assigned_account_id"]==self.users["peer"]["id"],"review_wrong_assignee")
   shared=self.get("peer",path).get("items",[]);require(len(shared)==1 and shared[0]["notes"]==self.marker,"same_company_review_not_visible")
   require(self.get("foreign",path).get("items",[])==foreign_before,"review_leaked_across_companies")
   stale=admin.request("POST","/api/aurora/legal/reviews",values);require(stale.status==409,"review_stale_change_allowed")
   fresh=self.get("admin",legal(mode="document",id=identifier))["document"]
   require(fresh["review_status"]==d["review_status"] and fresh["content_hash"]==d["content_hash"],"official_document_mutated_by_review")
   return {"status":200,"id":identifier,"assignee_id":self.users["peer"]["id"],"viewer_status":denied.status,"foreign_assignee_status":rejected.status,"stale_status":stale.status,"original_unchanged":True}
  self.check("review_assignment_tenant_role_and_original_integrity",review,("admin","peer","viewer","foreign","document"))
  def bundle():
   ids=[r["id"] for r in self.catalog if r.get("media_type")=="application/pdf"][:2];require(bool(ids),"original_required")
   response=self.clients["viewer"].request("POST","/api/aurora/legal/bundle",{"ids":ids});require(response.status==200,"viewer_bundle_manifest_denied")
   manifest=response.json();rows=manifest.get("items",[]);require([r["id"] for r in rows]==ids and len(rows)<=10,"bundle_manifest_incomplete")
   require(manifest.get("max_total_bytes")==100*1024*1024 and manifest.get("max_file_bytes")==FILE_LIMIT,"bundle_limits_changed")
   total=0
   for item in rows:
    require("storage_path" not in item and re.fullmatch(r"[a-zA-Z0-9_]+\.(pdf|html|docx)",item.get("filename","")),"bundle_private_or_unsafe_path")
    original=download_original(self.clients["viewer"],item["download_url"],item["content_hash"]);total+=len(original.body)
   require(total<=manifest["max_total_bytes"],"bundle_total_limit")
   duplicate=admin.request("POST","/api/aurora/legal/bundle",{"ids":[ids[0],ids[0]]});require(duplicate.status==400,"duplicate_bundle_ids_accepted")
   return {"status":200,"ids":ids,"originals_hash_verified":len(rows),"bytes":total,"duplicate_status":duplicate.status,"browser_zip_not_exercised":True}
  self.check("bundle_manifest_and_authorized_original_hashes",bundle,("admin","viewer","document"))
  def scheduled_originals():
   if not self.scheduled_original_ids:return {"result":"blocked","dependencies":["scheduled_original_ids_not_provided"]}
   rows=[]
   for identifier in self.scheduled_original_ids:
    document=self.get("viewer",legal(mode="document",id=identifier))["document"]
    original=download_original(self.clients["viewer"],"/api/aurora/legal/download?kind=document&id="+identifier,document["content_hash"])
    rows.append({"id":identifier,"bytes":len(original.body),"expected_sha256":document["content_hash"],"actual_sha256":hashlib.sha256(original.body).hexdigest(),"status":original.status})
   return {"status":200,"originals":rows,"bytes_rehashed":True}
  self.check("scheduled_originals_download_and_rehash",scheduled_originals,("viewer",))

  def pending_original():
   extraction=self.get("admin",query("overview",source_filter="extraction"))
   source=next((s for s in extraction.get("sources",[]) if s.get("last_original_hash") and s.get("pending_extraction")),None)
   if source is None:return {"result":"blocked","dependencies":["source_with_conserved_original_and_pending_extraction"]}
   result=download_original(self.clients["viewer"],"/api/aurora/legal/download?kind=source&id="+source["id"],source["last_original_hash"])
   return {"status":result.status,"id":source["id"],"bytes":len(result.body),"hash_verified":True}
  self.check("conserved_original_pending_extraction_download",pending_original,("admin","viewer"))
  def article():
   identifier=self.items["article"]["id"];response=self.get("viewer",legal(mode="article",id=identifier));require(response.get("item",{}).get("id")==identifier,"article_deep_link_missing")
   anonymous=Client(self.origin).request("GET",legal(mode="article",id=identifier));require(anonymous.status==401,"anonymous_article_accessible")
   return {"status":200,"id":identifier,"anonymous_status":anonymous.status,"browser_deep_link_not_exercised":True}
  self.check("article_id_access_requires_session",article,("viewer","article"))
  def restore():
   for role,enabled in self.favorite_restore:self.set_favorite(role,enabled)
   if self.review_restore:
    identifier,prior,current=self.review_restore
    values={k:prior[k] for k in ("assigned_account_id","responsible","status","notes")} if prior else {"assigned_account_id":None,"responsible":"","status":"pendiente","notes":self.marker+" synthetic check concluded"}
    response=admin.request("POST","/api/aurora/legal/reviews",{"document_id":identifier,"updated_at":current["updated_at"],**values});require(response.status==200,"synthetic_review_restore_failed")
   return {"status":200,"favorite_restores":len(self.favorite_restore),"review_restored":bool(self.review_restore),"records_deleted":0}
  self.check("restore_own_QA_preferences_and_review",restore,("admin",))
  for role in tuple(self.authenticated):
   def logout(r=role):
    response=self.clients[r].request("DELETE","/api/aurora/auth");require(response.status==200,"logout_http_status");return {"status":response.status}
   self.check("logout_"+role,logout)
  self.report["completed_at"]=datetime.now(timezone.utc).isoformat();self.report["summary"]={state:sum(c["result"]==state for c in self.report["checks"]) for state in ("pass","fail","blocked")};self.flush()
  return not self.report["summary"]["fail"] and not self.report["summary"]["blocked"]

def main():
 parser=argparse.ArgumentParser(description=__doc__);parser.add_argument("--credentials-file",required=True,type=Path);parser.add_argument("--report",type=Path,default=Path("_local/legal-50-smoke-report.json"));parser.add_argument("--allow-temporary-sessions",action="store_true");args=parser.parse_args()
 try:
  require(args.credentials_file.stat().st_mode & 0o077 == 0,"private_credentials_file_required")
  config=json.loads(args.credentials_file.read_text(encoding="utf-8"));config["allow_temporary_sessions"]=args.allow_temporary_sessions;smoke=LegalSmoke(config,args.report);complete=smoke.run();print(json.dumps({"result":"pass" if complete else "incomplete","summary":smoke.report["summary"]}));return 0 if complete else 1
 except Exception as error:print(json.dumps({"result":"blocked","error_type":type(error).__name__}),file=sys.stderr);return 2
if __name__=="__main__":sys.exit(main())
