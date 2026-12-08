import React, { useEffect, useState } from 'react';
import { Lock, ShieldCheck } from 'lucide-react';
import { isOfflineRuntime } from '../utils/aiClient';
import {
  claimOfflineTeacherPasscode,
  getOfflineTeacherAuthStatus,
  verifyOfflineTeacherPasscode,
} from '../utils/localTeacherStore';

interface TeacherAuthViewProps {
  onAuthenticated: (token: string, teacherName: string, isOfflineAuth: boolean) => void;
  onBackToStudent: () => void;
}

export const TeacherAuthView: React.FC<TeacherAuthViewProps> = ({
  onAuthenticated,
  onBackToStudent,
}) => {
  const [authMode, setAuthMode] = useState<'loading' | 'env' | 'claimed' | 'unclaimed'>('loading');
  const [offlineLocalMode, setOfflineLocalMode] = useState<boolean>(false);
  const [teacherName, setTeacherName] = useState('指导教师');
  const [passcode, setPasscode] = useState('');
  const [confirmPasscode, setConfirmPasscode] = useState('');
  const [errorMsg, setErrorMsg] = useState('');
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (isOfflineRuntime()) {
      const localStatus = getOfflineTeacherAuthStatus();
      setOfflineLocalMode(true);
      setAuthMode(localStatus.mode);
      if (localStatus.teacherName) setTeacherName(localStatus.teacherName);
      return;
    }

    fetch('/api/teacher/auth-status')
      .then((r) => {
        if (!r.ok) throw new Error('no-server');
        return r.json();
      })
      .then((data) => {
        if (data?.mode === 'env' || data?.mode === 'claimed' || data?.mode === 'unclaimed') {
          setOfflineLocalMode(false);
          setAuthMode(data.mode);
        } else {
          const localStatus = getOfflineTeacherAuthStatus();
          setOfflineLocalMode(true);
          setAuthMode(localStatus.mode);
        }
      })
      .catch(() => {
        const localStatus = getOfflineTeacherAuthStatus();
        setOfflineLocalMode(true);
        setAuthMode(localStatus.mode);
        if (localStatus.teacherName) setTeacherName(localStatus.teacherName);
      });
  }, []);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');

    const cleanPass = passcode.trim();
    if (!cleanPass) {
      setErrorMsg('请输入教师管理密码。');
      return;
    }

    if (authMode === 'unclaimed') {
      if (cleanPass.length < 6) {
        setErrorMsg('首次设置密码请至少输入 6 位字符。');
        return;
      }
      if (cleanPass !== confirmPasscode.trim()) {
        setErrorMsg('两次输入的密码不一致，请核对后重试。');
        return;
      }
    }

    setSubmitting(true);
    try {
      if (offlineLocalMode) {
        const cleanName = teacherName.trim() || '指导教师';
        if (authMode === 'unclaimed') {
          const token = claimOfflineTeacherPasscode(cleanPass, cleanName);
          onAuthenticated(token, cleanName, true);
          return;
        }
        const check = verifyOfflineTeacherPasscode(cleanPass);
        if (!check.ok || !check.token) {
          setErrorMsg('本地教师密码不正确，请核对后重试。');
          return;
        }
        onAuthenticated(check.token, cleanName, true);
        return;
      }

      const endpoint = authMode === 'unclaimed' ? '/api/teacher/claim' : '/api/teacher/login';
      const res = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          passcode: cleanPass,
          teacherName: teacherName.trim() || '指导教师',
        }),
      });
      const raw = await res.text();
      let data: { ok?: boolean; token?: string; teacherName?: string; error?: string } = {};
      try {
        data = JSON.parse(raw);
      } catch {
        // Non-JSON response
      }

      if (!res.ok || !data.token) {
        setErrorMsg(data.error || '身份验证未能完成，请检查密码或服务连接后再试。');
        return;
      }

      onAuthenticated(data.token, data.teacherName || '指导教师', false);
    } catch {
      setErrorMsg('网络连接异常，暂时无法连接教师端验证服务。');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <main className="max-w-[520px] mx-auto px-4 sm:px-6 py-12">
      <div className="bg-white border border-slate-200 rounded-xl p-6 sm:p-8 space-y-6">
        <div className="space-y-2 pb-4 border-b border-slate-100">
          <div className="flex items-center gap-2 text-blue-700 text-xs font-semibold">
            <Lock className="w-4 h-4" aria-hidden="true" />
            <span>
              {offlineLocalMode ? '离线本地模式 · 教师端独立入口' : '权限隔离 · 教师端独立入口'}
            </span>
          </div>
          <h1 className="text-xl font-bold text-slate-900">
            {authMode === 'unclaimed' ? '首次使用：初始化教师端管理密码' : '教师身份验证'}
          </h1>
          <p className="text-xs text-slate-600 leading-relaxed">
            学生以游客身份直接参与作答，无法查看他人日志或题目配置。登录教师端后，可专属访问「问卷结果」「过程日志与盲评」「题目配置」以及「离线问卷分发与 AI 接口设置」。
          </p>
        </div>

        {authMode === 'loading' ? (
          <p className="text-xs text-slate-500 py-6 text-center">正在检查教师端认证状态…</p>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-4">
            {authMode === 'unclaimed' && (
              <div className="p-3.5 bg-blue-50/70 border border-blue-200 rounded-lg flex items-start gap-2.5 text-xs text-slate-700 leading-relaxed">
                <ShieldCheck className="w-4 h-4 text-blue-700 shrink-0 mt-0.5" aria-hidden="true" />
                <span>
                  {offlineLocalMode
                    ? '当前处于纯离线 HTML 模式，请设置本机教师端管理密码（加密保存在当前浏览器本地，后续凭此密码登录并汇总导入学生 Excel 答卷）。'
                    : (
                      <>
                        检测到系统尚未配置环境变量 <code className="font-mono">TEACHER_PASSCODE</code>，请在此设置教师端初始密码（服务端将加密保存，后续凭此密码登录）。
                      </>
                    )}
                </span>
              </div>
            )}

            <div>
              <label htmlFor="teacher-name" className="block text-sm font-medium text-slate-800">
                教师或评分者称呼
              </label>
              <input
                id="teacher-name"
                type="text"
                value={teacherName}
                onChange={(e) => setTeacherName(e.target.value)}
                placeholder="例如：张老师 / Rater-A"
                className="mt-1.5 w-full px-3.5 py-2.5 text-sm bg-white border border-slate-300 rounded-lg text-slate-900 focus:outline-none focus:border-blue-700 focus:ring-2 focus:ring-blue-100"
              />
            </div>

            <div>
              <label htmlFor="teacher-passcode" className="block text-sm font-medium text-slate-800">
                {authMode === 'unclaimed' ? '设置教师端管理密码（至少 6 位）' : '教师端管理密码'}
              </label>
              <input
                id="teacher-passcode"
                type="password"
                value={passcode}
                onChange={(e) => setPasscode(e.target.value)}
                placeholder="请输入密码"
                autoComplete={authMode === 'unclaimed' ? 'new-password' : 'current-password'}
                className="mt-1.5 w-full px-3.5 py-2.5 text-sm bg-white border border-slate-300 rounded-lg text-slate-900 focus:outline-none focus:border-blue-700 focus:ring-2 focus:ring-blue-100"
              />
            </div>

            {authMode === 'unclaimed' && (
              <div>
                <label
                  htmlFor="teacher-passcode-confirm"
                  className="block text-sm font-medium text-slate-800"
                >
                  确认管理密码
                </label>
                <input
                  id="teacher-passcode-confirm"
                  type="password"
                  value={confirmPasscode}
                  onChange={(e) => setConfirmPasscode(e.target.value)}
                  placeholder="再次输入以确认"
                  autoComplete="new-password"
                  className="mt-1.5 w-full px-3.5 py-2.5 text-sm bg-white border border-slate-300 rounded-lg text-slate-900 focus:outline-none focus:border-blue-700 focus:ring-2 focus:ring-blue-100"
                />
              </div>
            )}

            {errorMsg && (
              <div
                role="alert"
                className="p-3 text-xs text-red-700 bg-red-50 border border-red-200 rounded-lg"
              >
                {errorMsg}
              </div>
            )}

            <div className="pt-1 flex items-center justify-between gap-3">
              <button
                type="button"
                onClick={onBackToStudent}
                className="px-4 py-2.5 text-sm text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 cursor-pointer"
              >
                返回学生端
              </button>
              <button
                type="submit"
                disabled={submitting}
                className="flex-1 py-2.5 px-4 text-sm font-medium text-white bg-blue-700 rounded-lg hover:bg-blue-800 disabled:opacity-60 transition-colors cursor-pointer"
              >
                {submitting
                  ? '正在验证…'
                  : authMode === 'unclaimed'
                  ? '完成初始化并进入教师端'
                  : '登录教师端'}
              </button>
            </div>
          </form>
        )}
      </div>
    </main>
  );
};
