-- Run this once in Neon: SQL Editor > paste > Run.

create table if not exists users (
  id            serial primary key,
  name          text not null,
  phone         text not null unique,
  password_hash text not null,
  role          text not null default 'student' check (role in ('student','teacher')),
  level         text check (level in ('A1','A2','B1','B2','C1','C2')),
  points        int  not null default 0,
  streak        int  not null default 0,
  last_active   date,
  trial_ends_at timestamptz,
  paid_until    timestamptz,
  created_at    timestamptz not null default now()
);

create table if not exists lessons (
  id         serial primary key,
  level      text not null check (level in ('A1','A2','B1','B2','C1','C2')),
  position   int  not null,
  title      text not null,
  minutes    int  not null default 15,
  video_url  text,
  body       text not null default '',
  homework   text not null default '',
  quiz       jsonb not null default '[]',
  created_at timestamptz not null default now()
);
create index if not exists idx_lessons_level on lessons (level, position);

create table if not exists progress (
  user_id      int not null references users(id) on delete cascade,
  lesson_id    int not null references lessons(id) on delete cascade,
  score        int not null,
  completed_at timestamptz not null default now(),
  primary key (user_id, lesson_id)
);

create table if not exists submissions (
  id         serial primary key,
  user_id    int not null references users(id) on delete cascade,
  lesson_id  int not null references lessons(id) on delete cascade,
  text       text not null default '',
  audio      text,
  feedback   text,
  created_at timestamptz not null default now()
);

create table if not exists doubts (
  id          serial primary key,
  user_id     int not null references users(id) on delete cascade,
  lesson_id   int references lessons(id) on delete set null,
  question    text not null,
  answer      text,
  created_at  timestamptz not null default now(),
  answered_at timestamptz
);
