## 9. User profiles — البروفايل

The profile is the permanent identity layer across the whole application. It can display the user's name and handle, optional age and city, level and title, biography, friend/game/win counts, editable profile action, gallery capacity and achievements.

### 9.1 Profile fields

| Field | Visibility |
| --- | --- |
| Permanent user ID | Internal |
| Username | Public according to profile visibility |
| Display name | Public according to profile visibility |
| Full name | Private by default |
| Phone number | Private |
| Email address | Private |
| Date of birth | Private |
| Displayed age | Optional outside dating |
| Gender | User-controlled |
| Biography | User-controlled |
| Profile photograph | User-controlled |
| Gallery | User-controlled |
| City/governorate | Optional |
| Interests | User-controlled |
| Friend count | User-controlled |
| Friends list | User-controlled |
| Joined date | Optional display |
| Online status | Privacy-controlled |
| Last seen | Privacy-controlled |
| XP and level | User-controlled visibility |
| Skill rankings | Visible in applicable competitions |
| Achievements | User-controlled |
| Dating participation | Private outside dating |
| Account verification labels | Precisely describe what was verified |

### 9.2 Photo management

Mandatory requirements:

- One editable profile photo.
- Maximum 10 gallery photos, excluding the primary profile photo.
- Users can upload, replace, reorder and delete their gallery photos.

Production photo processing supports cropping, rotation, compression, thumbnail generation, format conversion, caption editing, upload progress, retry and individual-photo visibility.

| Property | Proposed limit |
| --- | --- |
| Maximum original photo size | 15 MB |
| Profile display image | 512×512px |
| Gallery processing resolution | Up to 1,600px on long edge |
| Formats | JPEG, PNG, WebP, HEIC if supported by processing |
| Metadata | Strip EXIF location and device details |
| Storage | Private object storage |
| Delivery | Authorized CDN/media access |
| Moderation | Automated checks and human review where required |

The 10-photo limit is enforced transactionally by the server, not just through the upload interface.

### 9.3 Profile customization

Users can choose themes, profile frames, badges, backgrounds and earned cosmetic items.

Cosmetics must not imitate official verification, administrator or moderator badges.

Premium profile customization changes presentation rather than providing inappropriate access to other users.

Frontend: `/u/[username]`, `/profile/me`, `/profile/edit`, `/profile/gallery`, `/profile/achievements`, `/profile/statistics`.

Database: `user_profiles`, `user_photos`, `profile_preferences`, `profile_customizations`, `user_statistics`, `achievements`, `user_achievements`, `user_privacy_settings`.

