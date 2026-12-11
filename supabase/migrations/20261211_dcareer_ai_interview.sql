-- ============================================================================
-- D-CAREER AI INTERVIEW - SUPABASE DATABASE MIGRATION & RLS POLICIES
-- Ngày tạo: 2026-12-11
-- Mô tả:
--   1. Bổ sung 5 bảng lõi cho D-CAREER AI INTERVIEW:
--      - public.interview_sessions
--      - public.interview_questions
--      - public.interview_answers
--      - public.interview_evaluations
--      - public.interview_reports
--   2. Bổ sung bảng quản lý nguyên tử 1 lượt miễn phí trọn đời cho gói FREE:
--      - public.interview_free_trials (KHÔNG bị reset khi xóa lịch sử phỏng vấn)
--   3. Hàm RPC nguyên tử public.claim_free_interview_trial(p_user_id uuid)
--   4. Bổ sung cột lưu giá tại thời điểm cấp gói trên membership_subscriptions
--      (nếu chưa có) để bảo toàn giá trị lịch sử của các gói/đơn cũ.
--   5. Kích hoạt Row Level Security (RLS) đảm bảo người dùng chỉ xem/xóa được
--      dữ liệu phỏng vấn của chính mình.
-- ============================================================================

CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- Bảo toàn lịch sử giá của các gói thành viên đã cấp trước khi điều chỉnh +10.000 VNĐ
ALTER TABLE IF EXISTS public.membership_subscriptions
  ADD COLUMN IF NOT EXISTS price_vnd INTEGER;

-- Trigger tự động cập nhật updated_at
CREATE OR REPLACE FUNCTION public.set_interview_updated_at()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$;

-- ============================================================================
-- 1. BẢNG interview_sessions (Phiên phỏng vấn AI)
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.interview_sessions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  position TEXT NOT NULL,
  level TEXT NOT NULL,
  language TEXT NOT NULL DEFAULT 'vi' CHECK (language IN ('vi', 'en', 'zh')),
  interview_type TEXT NOT NULL DEFAULT 'comprehensive'
    CHECK (interview_type IN ('hr', 'technical', 'situational', 'comprehensive')),
  total_questions INTEGER NOT NULL DEFAULT 5
    CHECK (total_questions IN (5, 10, 15, 20)),
  current_question_index INTEGER NOT NULL DEFAULT 1,
  cv_file_name TEXT,
  cv_summary TEXT,
  jd_text TEXT,
  source_job_id UUID,
  greeting_message TEXT,
  plan_at_creation TEXT NOT NULL DEFAULT 'free',
  used_free_trial BOOLEAN NOT NULL DEFAULT false,
  duration_seconds INTEGER NOT NULL DEFAULT 0,
  overall_score INTEGER CHECK (overall_score IS NULL OR (overall_score >= 0 AND overall_score <= 100)),
  status TEXT NOT NULL DEFAULT 'in_progress'
    CHECK (status IN ('in_progress', 'completed', 'abandoned')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  completed_at TIMESTAMPTZ
);

CREATE INDEX IF NOT EXISTS idx_interview_sessions_user_created
  ON public.interview_sessions(user_id, created_at DESC);

DROP TRIGGER IF EXISTS trg_interview_sessions_updated_at ON public.interview_sessions;
CREATE TRIGGER trg_interview_sessions_updated_at
  BEFORE UPDATE ON public.interview_sessions
  FOR EACH ROW EXECUTE FUNCTION public.set_interview_updated_at();

-- ============================================================================
-- 2. BẢNG interview_free_trials (Quản lý đúng 1 lượt miễn phí cho tài khoản FREE)
--    Lưu độc lập với interview_sessions (ON DELETE SET NULL cho first_session_id)
--    để khi người dùng xóa lịch sử phỏng vấn cũng KHÔNG bị reset lượt miễn phí.
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.interview_free_trials (
  user_id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  first_session_id UUID REFERENCES public.interview_sessions(id) ON DELETE SET NULL,
  claimed_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Hàm RPC nguyên tử để cấp và khóa lượt miễn phí (chống race condition gọi song song)
CREATE OR REPLACE FUNCTION public.claim_free_interview_trial(p_user_id UUID)
RETURNS BOOLEAN
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_inserted UUID;
BEGIN
  INSERT INTO public.interview_free_trials (user_id, claimed_at)
  VALUES (p_user_id, now())
  ON CONFLICT (user_id) DO NOTHING
  RETURNING user_id INTO v_inserted;

  RETURN v_inserted IS NOT NULL;
END;
$$;

REVOKE ALL ON FUNCTION public.claim_free_interview_trial(UUID) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.claim_free_interview_trial(UUID) TO service_role;

-- ============================================================================
-- 3. BẢNG interview_questions (Câu hỏi phỏng vấn theo từng phiên)
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.interview_questions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  session_id UUID NOT NULL REFERENCES public.interview_sessions(id) ON DELETE CASCADE,
  question_index INTEGER NOT NULL CHECK (question_index >= 1 AND question_index <= 20),
  question_text TEXT NOT NULL,
  question_category TEXT,
  interviewer_intent TEXT,
  is_follow_up BOOLEAN NOT NULL DEFAULT false,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT uq_interview_question_per_session UNIQUE (session_id, question_index)
);

CREATE INDEX IF NOT EXISTS idx_interview_questions_session
  ON public.interview_questions(session_id, question_index);

DROP TRIGGER IF EXISTS trg_interview_questions_updated_at ON public.interview_questions;
CREATE TRIGGER trg_interview_questions_updated_at
  BEFORE UPDATE ON public.interview_questions
  FOR EACH ROW EXECUTE FUNCTION public.set_interview_updated_at();

-- ============================================================================
-- 4. BẢNG interview_answers (Câu trả lời của ứng viên - hỗ trợ Text & Voice)
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.interview_answers (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  question_id UUID NOT NULL UNIQUE REFERENCES public.interview_questions(id) ON DELETE CASCADE,
  session_id UUID NOT NULL REFERENCES public.interview_sessions(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  answer_text TEXT NOT NULL,
  answer_mode TEXT NOT NULL DEFAULT 'text' CHECK (answer_mode IN ('text', 'voice')),
  time_spent_seconds INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_interview_answers_session
  ON public.interview_answers(session_id);

DROP TRIGGER IF EXISTS trg_interview_answers_updated_at ON public.interview_answers;
CREATE TRIGGER trg_interview_answers_updated_at
  BEFORE UPDATE ON public.interview_answers
  FOR EACH ROW EXECUTE FUNCTION public.set_interview_updated_at();

-- ============================================================================
-- 5. BẢNG interview_evaluations (AI chấm điểm & nhận xét chi tiết từng câu trả lời)
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.interview_evaluations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  answer_id UUID NOT NULL UNIQUE REFERENCES public.interview_answers(id) ON DELETE CASCADE,
  question_id UUID NOT NULL UNIQUE REFERENCES public.interview_questions(id) ON DELETE CASCADE,
  session_id UUID NOT NULL REFERENCES public.interview_sessions(id) ON DELETE CASCADE,
  overall_score INTEGER NOT NULL CHECK (overall_score BETWEEN 0 AND 100),
  relevance_score INTEGER NOT NULL CHECK (relevance_score BETWEEN 0 AND 100),
  technical_score INTEGER NOT NULL CHECK (technical_score BETWEEN 0 AND 100),
  logic_score INTEGER NOT NULL CHECK (logic_score BETWEEN 0 AND 100),
  problem_solving_score INTEGER NOT NULL CHECK (problem_solving_score BETWEEN 0 AND 100),
  communication_score INTEGER NOT NULL CHECK (communication_score BETWEEN 0 AND 100),
  jd_fit_score INTEGER NOT NULL CHECK (jd_fit_score BETWEEN 0 AND 100),
  ai_comment TEXT NOT NULL,
  strengths JSONB NOT NULL DEFAULT '[]'::jsonb,
  weaknesses JSONB NOT NULL DEFAULT '[]'::jsonb,
  missing_points JSONB NOT NULL DEFAULT '[]'::jsonb,
  recruiter_expectations TEXT NOT NULL,
  better_answer TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_interview_evaluations_session
  ON public.interview_evaluations(session_id);

DROP TRIGGER IF EXISTS trg_interview_evaluations_updated_at ON public.interview_evaluations;
CREATE TRIGGER trg_interview_evaluations_updated_at
  BEFORE UPDATE ON public.interview_evaluations
  FOR EACH ROW EXECUTE FUNCTION public.set_interview_updated_at();

-- ============================================================================
-- 6. BẢNG interview_reports (Báo cáo năng lực tổng hợp sau buổi phỏng vấn)
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.interview_reports (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  session_id UUID NOT NULL UNIQUE REFERENCES public.interview_sessions(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  overall_score INTEGER NOT NULL CHECK (overall_score BETWEEN 0 AND 100),
  relevance_score INTEGER NOT NULL CHECK (relevance_score BETWEEN 0 AND 100),
  technical_score INTEGER NOT NULL CHECK (technical_score BETWEEN 0 AND 100),
  logic_score INTEGER NOT NULL CHECK (logic_score BETWEEN 0 AND 100),
  problem_solving_score INTEGER NOT NULL CHECK (problem_solving_score BETWEEN 0 AND 100),
  communication_score INTEGER NOT NULL CHECK (communication_score BETWEEN 0 AND 100),
  jd_fit_score INTEGER NOT NULL CHECK (jd_fit_score BETWEEN 0 AND 100),
  executive_summary TEXT NOT NULL,
  question_scores JSONB NOT NULL DEFAULT '[]'::jsonb,
  strengths JSONB NOT NULL DEFAULT '[]'::jsonb,
  weaknesses JSONB NOT NULL DEFAULT '[]'::jsonb,
  weak_answers JSONB NOT NULL DEFAULT '[]'::jsonb,
  recommendations JSONB NOT NULL DEFAULT '[]'::jsonb,
  practice_roadmap JSONB NOT NULL DEFAULT '[]'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_interview_reports_user
  ON public.interview_reports(user_id, created_at DESC);

DROP TRIGGER IF EXISTS trg_interview_reports_updated_at ON public.interview_reports;
CREATE TRIGGER trg_interview_reports_updated_at
  BEFORE UPDATE ON public.interview_reports
  FOR EACH ROW EXECUTE FUNCTION public.set_interview_updated_at();

-- ============================================================================
-- 7. THIẾT LẬP SUPABASE ROW LEVEL SECURITY (RLS)
-- ============================================================================
ALTER TABLE public.interview_free_trials ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.interview_sessions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.interview_questions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.interview_answers ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.interview_evaluations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.interview_reports ENABLE ROW LEVEL SECURITY;

-- Người dùng chỉ được ĐỌC trạng thái lượt Free của chính mình (KHÔNG được sửa/xóa)
DROP POLICY IF EXISTS "Users read own free trial" ON public.interview_free_trials;
CREATE POLICY "Users read own free trial"
  ON public.interview_free_trials
  FOR SELECT
  TO authenticated
  USING (auth.uid() = user_id);

-- Người dùng chỉ được XEM và XÓA phiên phỏng vấn của chính mình
DROP POLICY IF EXISTS "Users read own interview sessions" ON public.interview_sessions;
CREATE POLICY "Users read own interview sessions"
  ON public.interview_sessions
  FOR SELECT
  TO authenticated
  USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "Users delete own interview sessions" ON public.interview_sessions;
CREATE POLICY "Users delete own interview sessions"
  ON public.interview_sessions
  FOR DELETE
  TO authenticated
  USING (auth.uid() = user_id);

-- Người dùng chỉ được XEM câu hỏi thuộc phiên phỏng vấn của mình
DROP POLICY IF EXISTS "Users read own interview questions" ON public.interview_questions;
CREATE POLICY "Users read own interview questions"
  ON public.interview_questions
  FOR SELECT
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.interview_sessions s
      WHERE s.id = interview_questions.session_id
        AND s.user_id = auth.uid()
    )
  );

-- Người dùng chỉ được XEM câu trả lời của chính mình
DROP POLICY IF EXISTS "Users read own interview answers" ON public.interview_answers;
CREATE POLICY "Users read own interview answers"
  ON public.interview_answers
  FOR SELECT
  TO authenticated
  USING (auth.uid() = user_id);

-- Người dùng chỉ được XEM đánh giá thuộc phiên phỏng vấn của mình
DROP POLICY IF EXISTS "Users read own interview evaluations" ON public.interview_evaluations;
CREATE POLICY "Users read own interview evaluations"
  ON public.interview_evaluations
  FOR SELECT
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.interview_sessions s
      WHERE s.id = interview_evaluations.session_id
        AND s.user_id = auth.uid()
    )
  );

-- Người dùng chỉ được XEM báo cáo phỏng vấn của chính mình
DROP POLICY IF EXISTS "Users read own interview reports" ON public.interview_reports;
CREATE POLICY "Users read own interview reports"
  ON public.interview_reports
  FOR SELECT
  TO authenticated
  USING (auth.uid() = user_id);


-- ============================================================
-- GRANTS (bắt buộc để backend dùng service_role truy cập bảng mới)
-- ============================================================
GRANT USAGE ON SCHEMA public TO service_role;

GRANT ALL ON TABLE
  public.interview_sessions,
  public.interview_questions,
  public.interview_answers,
  public.interview_evaluations,
  public.interview_reports,
  public.interview_free_trials
TO service_role;

GRANT SELECT, DELETE ON TABLE public.interview_sessions TO authenticated;
GRANT SELECT ON TABLE
  public.interview_questions,
  public.interview_answers,
  public.interview_evaluations,
  public.interview_reports,
  public.interview_free_trials
TO authenticated;

GRANT EXECUTE ON FUNCTION public.claim_free_interview_trial(uuid) TO service_role;

NOTIFY pgrst, 'reload schema';
