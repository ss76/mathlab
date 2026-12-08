import React, { useState } from 'react';
import { Menu, X } from 'lucide-react';

export type ActiveTab =
  | 'onboarding'
  | 'workspace'
  | 'protocol'
  | 'teacher_login'
  | 'teacher_questionnaires'
  | 'teacher_logs'
  | 'teacher_tasks'
  | 'teacher_distribute';

interface TopBarProps {
  activeTab: ActiveTab;
  onNavigate: (tab: ActiveTab) => void;
  hasActiveSession: boolean;
  isTeacherAuthenticated: boolean;
  hideTeacherEntry?: boolean;
  onPrimaryAction: () => void;
}

export const TopBar: React.FC<TopBarProps> = ({
  activeTab,
  onNavigate,
  hasActiveSession,
  isTeacherAuthenticated,
  hideTeacherEntry = false,
  onPrimaryAction,
}) => {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const navItems: { id: ActiveTab; label: string }[] = isTeacherAuthenticated
    ? [
        { id: 'teacher_questionnaires', label: '问卷结果' },
        { id: 'teacher_logs', label: '过程日志' },
        { id: 'teacher_tasks', label: '题目配置' },
        { id: 'teacher_distribute', label: '分发与接口' },
        { id: 'onboarding', label: '学生端预览' },
      ]
    : [
        { id: 'onboarding', label: '被试与选题' },
        { id: 'workspace', label: '实验工作台' },
        { id: 'protocol', label: '四题与规范' },
        ...(hideTeacherEntry ? [] : [{ id: 'teacher_login' as ActiveTab, label: '教师入口' }]),
      ];

  const handleSelectNav = (tab: ActiveTab) => {
    onNavigate(tab);
    setMobileMenuOpen(false);
  };

  const primaryLabel = isTeacherAuthenticated
    ? '退出教师端'
    : hasActiveSession
    ? '新建实验会话'
    : '开始实验';

  return (
    <header className="sticky top-0 z-30 bg-white/95 backdrop-blur-sm border-b border-slate-200">
      <div className="max-w-[1380px] mx-auto px-4 sm:px-6 h-14 sm:h-16 flex items-center justify-between gap-4 sm:gap-8">
        {/* Zone 1: Single-element Brand Wordmark */}
        <button
          type="button"
          onClick={() =>
            handleSelectNav(isTeacherAuthenticated ? 'teacher_questionnaires' : 'onboarding')
          }
          className="text-lg font-bold tracking-tight text-slate-900 whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700"
        >
          AI-MathLab
        </button>

        {/* Zone 2: Clean single-line text navigation links (desktop) */}
        <nav aria-label="主导航" className="hidden md:flex items-center gap-7">
          {navItems.map((item) => {
            const isActive = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => handleSelectNav(item.id)}
                aria-current={isActive ? 'page' : undefined}
                className={`py-1 text-sm font-medium transition-colors whitespace-nowrap shrink-0 border-b-2 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700 ${
                  isActive
                    ? 'text-blue-700 border-blue-700'
                    : 'text-slate-600 border-transparent hover:text-slate-900 hover:border-slate-300'
                }`}
              >
                {item.label}
              </button>
            );
          })}
        </nav>

        {/* Zone 3: Single Primary Action + Mobile Menu Trigger */}
        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => {
              setMobileMenuOpen(false);
              onPrimaryAction();
            }}
            className={`px-3.5 sm:px-4 py-2 text-xs sm:text-sm font-medium rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700 ${
              isTeacherAuthenticated
                ? 'text-slate-700 bg-white border border-slate-300 hover:bg-slate-50'
                : 'text-white bg-blue-700 hover:bg-blue-800'
            }`}
          >
            {primaryLabel}
          </button>

          <button
            type="button"
            onClick={() => setMobileMenuOpen((v) => !v)}
            aria-expanded={mobileMenuOpen}
            aria-label={mobileMenuOpen ? '关闭导航菜单' : '打开导航菜单'}
            className="md:hidden p-2 text-slate-700 rounded-lg border border-slate-200 hover:bg-slate-50 cursor-pointer"
          >
            {mobileMenuOpen ? (
              <X className="w-5 h-5" aria-hidden="true" />
            ) : (
              <Menu className="w-5 h-5" aria-hidden="true" />
            )}
          </button>
        </div>
      </div>

      {/* Mobile Dropdown Nav */}
      {mobileMenuOpen && (
        <nav
          aria-label="移动端主导航"
          className="md:hidden border-t border-slate-200 bg-white px-4 py-2 grid grid-cols-2 gap-1.5"
        >
          {navItems.map((item) => {
            const isActive = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => handleSelectNav(item.id)}
                aria-current={isActive ? 'page' : undefined}
                className={`px-3 py-2.5 text-left text-sm font-medium rounded-lg transition-colors cursor-pointer ${
                  isActive
                    ? 'bg-blue-50 text-blue-700'
                    : 'text-slate-700 hover:bg-slate-50'
                }`}
              >
                {item.label}
              </button>
            );
          })}
        </nav>
      )}
    </header>
  );
};
