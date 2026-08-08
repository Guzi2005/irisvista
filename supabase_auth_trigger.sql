-- ===========================================================
-- Supabase Auth → public.users 自动同步 trigger
-- 对齐 schema.sql v3
-- 在 Supabase Dashboard SQL Editor 中执行（已包含在 supabase_init_v3.sql）
-- ===========================================================

-- users 表已由 supabase_init_v3.sql 创建
-- 此 trigger 函数已包含在 init 脚本末尾
-- 单独执行此文件仅用于修复已有部署

-- 确保 users 表有 auth_user_id 列
-- ALTER TABLE public.users ADD COLUMN IF NOT EXISTS auth_user_id UUID UNIQUE;

CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER AS $$
BEGIN
  INSERT INTO public.users (
    auth_user_id,
    email,
    display_name,
    username
  )
  VALUES (
    NEW.id,
    NEW.email,
    COALESCE(NEW.raw_user_meta_data->>'display_name', split_part(NEW.email, '@', 1)),
    COALESCE(NEW.raw_user_meta_data->>'username', split_part(NEW.email, '@', 1))
  )
  ON CONFLICT (auth_user_id) DO NOTHING;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public;

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();
