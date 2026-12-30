# TripTrack Feature Plan: Secure Document Vault

This document outlines the architecture, security mechanisms, database representation, and user interfaces for the **Secure Document Vault**. This feature allows travelers to upload, store, and download travel documents (boarding passes, hotel reservations, insurance records, passport copies) securely.

---

## 1. Security & Storage Architecture

Travel documents (especially copies of passports and booking receipts) contain highly sensitive personal information. We must implement a strict access-control system.

```mermaid
sequenceDiagram
    autonumber
    actor User as Group Traveler
    participant Server as Flask Server
    participant Storage as Cloud Storage (S3)
    
    User->>Server: Request Document Download (document_id)
    Note over Server: Check user's Itinerary membership & role
    Server->>Server: Validate authorization
    alt Authorized
        Server->>Storage: Generate Short-Lived Signed URL (valid 5m)
        Storage-->>Server: Return Signed URL
        Server-->>User: Redirect/Send URL for Secure Download
    else Unauthorized
        Server-->>User: Return HTTP 403 Forbidden
    end
```

### Storage Providers

* **Production:** Amazon S3 or Google Cloud Storage using private bucket policies (objects cannot be accessed publicly).
* **Development:** Local folder storage `/uploads/` outside the web root, served via Flask routes verifying auth.

---

## 2. Database Schema Design

We track document metadata in the database, while physical files are stored in object storage under randomized UUID names.

```python
# event-planner-app-backend/src/models/travel_document.py

from ..extensions import Base
from sqlalchemy import Integer, String, ForeignKey, DateTime
from sqlalchemy.orm import Mapped, mapped_column
from datetime import datetime, timezone

class TravelDocument(Base):
    __tablename__ = "travel_documents"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    itinerary_id: Mapped[int] = mapped_column(Integer, ForeignKey("itineraries.id"), index=True)
    
    # File Metadata
    original_name: Mapped[str] = mapped_column(String(200)) # e.g. "flight_ticket.pdf"
    stored_uuid: Mapped[str] = mapped_column(String(100), unique=True) # e.g. "e3b0c442-..."
    mime_type: Mapped[str] = mapped_column(String(100)) # e.g. "application/pdf"
    file_size: Mapped[int] = mapped_column(Integer) # size in bytes
    
    # Access Level
    # Values: "everyone" (all group members), "admins_only", "uploader_only" (private)
    privacy_level: Mapped[str] = mapped_column(String(30), default="everyone")
    
    # Audit log
    uploaded_by_id: Mapped[int] = mapped_column(Integer, ForeignKey("users.id"))
    created_at: Mapped[datetime] = mapped_column(DateTime, default=lambda: datetime.now(timezone.utc))
```

---

## 3. API Routes

1. `GET /api/itineraries/<int:itinerary_id>/documents` -> Return metadata for all documents the active user is authorized to see.
2. `POST /api/itineraries/<int:itinerary_id>/documents/upload` -> Multipart/form-data upload. Generates a UUID, stores the file, and logs metadata.
3. `GET /api/itineraries/<int:itinerary_id>/documents/<int:document_id>/download` -> Verifies user role/privacy permissions, generates a short-lived URL (or streams the file), and forwards the user.
4. `DELETE /api/itineraries/<int:itinerary_id>/documents/<int:document_id>` -> Deletes file from storage and records from the database.

---

## 4. Open-Ended Questions for Review

Please review the following design and security considerations:

> [!IMPORTANT]
> **Q1: Should we implement Encryption-at-Rest on the server?**
> Standard storage buckets encrypt data at-rest using cloud-managed keys. However, for sensitive documents like passport scans, we can perform application-level encryption:
>
> * *Option A (High Security):* The backend encrypts files using a secret key before writing them to disk/S3. Only the backend can decrypt them on download requests. (Prevents data leaks if the storage bucket is misconfigured, but adds processing overhead).
> [!NOTE]
> **Q2: Document Privacy Levels?**
>
> * we support private documents (e.g., a traveler uploads their personal passport copy which only they and the Trip Admin can view)
> [!TIP]
> **Q3: Direct File Previews?**
> Do we want to support in-app document previews (e.g., viewing PDFs or image attachments directly in a popup viewer inside the app), or is a simple list of files with download buttons sufficient? We support previews
