# Quantex - Build Specification (build.md)

## Project Overview

Quantex is an AI-powered Financial Management and Tax Compliance Software-as-a-Service (SaaS) platform designed for businesses.

The platform provides document management, OCR-based extraction, AI-powered financial analysis, and tax computation capabilities. The initial release focuses on two core modules:

1. CloudStack
2. TaxFlow

The system uses:

- Backend: Spring Boot (Java)
- Frontend: React
- Database: Supabase PostgreSQL
- File Storage: Supabase Storage (abstract storage layer required to allow future migration)
- Authentication: JWT-based authentication
- AI Processing: Modular AI service layer

## Multi-Tenant Design

The system is business-centric.

Users cannot self-register.

All access originates from a registered business created by Quantex administrators.

Every business acts as a tenant.

All business data must be isolated.

Clients can only access data belonging to their assigned business.

Administrators can access all businesses.

## User Types

### Super Admin
- Create Admin accounts
- Create Businesses
- Update Business information
- Manage subscriptions
- Manage tax rules
- View all businesses
- Access audit logs

Default Account:
- Email: admin.super@quantex.com
- Password: Super@2027
- Force password reset on first login

### Admin
- Create businesses
- Create client users
- Create auditor users
- Update business information
- Update subscriptions

### Client
- Access own business data only
- Upload documents
- View dashboards
- Update profile

### Auditor
- Temporary read-only access
- Expiration date required
- Access automatically revoked after expiration

## Business Entity

Fields:
- Business ID
- Business Name
- Registration Number
- Primary Email
- Primary Phone Number
- Address
- Subscription ID
- Storage Allocation
- Storage Used
- Status
- Created Date
- Updated Date

## Subscription System

Subscriptions belong to Businesses.

### Core Tier
- Approx. JMD $35,000 equivalent monthly
- Includes CloudStack
- Includes TaxFlow
- Minimum 3 users
- 3GB storage

Architecture must support future subscription tiers and feature flags.

## CloudStack

Document management and extraction platform.

Features:
- PDF Upload
- Image Upload
- Excel Upload
- CSV Upload
- OCR Processing
- Categorization
- Income/Expense Classification
- Preview
- Browser Viewing
- Download
- Delete

Deleting a document must remove:
- Associated records
- Extracted data
- Tax calculations

Dashboard Metrics:
- Current Income
- Current Expense
- Potential Income
- Potential Expense
- Input Tax
- Output Tax
- Net Tax
- Records Pending Review

## TaxFlow

AI-assisted Jamaican GCT engine.

Supported GCT Categories:
- Standard Rated (15%)
- Tourism Rate (10%)
- Telecommunications Rate (25%)
- Zero Rated (0%)
- Exempt

Tax rules must be configurable and never hardcoded.

Only Super Admin may update tax rules.

Tax Rule Fields:
- Rule ID
- Rule Name
- Tax Category
- Tax Percentage
- Effective Date
- Expiration Date
- Active Status

AI Responsibilities:
1. Determine whether GCT applies.
2. Determine applicable category.
3. Calculate tax.
4. Flag discrepancies.

If User Tax != AI Tax:
- Review Status = PENDING_REVIEW

Calculations:
- Output Tax = Sum of income taxes
- Input Tax = Sum of expense taxes
- Net Tax = Output Tax - Input Tax

## Scalability

Support:
- Multiple tenants
- Concurrent uploads
- Background processing
- Horizontal scaling

Recommended:
- RabbitMQ or Kafka
- Async processing queues
- Retry mechanisms

## Storage Layer

Use storage abstraction.

Current:
- Supabase Storage

Future:
- AWS S3
- Azure Blob Storage
- Google Cloud Storage

## Security

Implement:
- JWT Authentication
- RBAC
- Tenant Isolation
- Password Encryption
- Audit Logging

## Deliverables

1. Architecture
2. Database Schema
3. ERD
4. Backend Structure
5. Frontend Structure
6. Authentication Design
7. RBAC Design
8. Multi-Tenant Design
9. CloudStack Design
10. TaxFlow Design
11. Queue Design
12. Storage Abstraction
13. API Specification
14. AI Integration Layer
15. Deployment Strategy
16. Security Strategy
17. Audit Logging Strategy
