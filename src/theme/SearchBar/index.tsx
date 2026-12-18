import React, { type ReactNode } from 'react';
import SearchBar from '@theme-original/SearchBar';
import type SearchBarType from '@theme/SearchBar';
import type { WrapperProps } from '@docusaurus/types';
import { useLocation } from '@docusaurus/router';

type Props = WrapperProps<typeof SearchBarType>;

/**
 * 搜索框在文档、告警规则库、独立集成详情页与博客显示。
 *
 * 首页、集成总目录（页内自带大型模板过滤框）、对比、下载、Categraf 这些是营销/落地页，
 * 顶栏再摆一个搜索框只是噪音；有正文树可搜的是上述四个内容区。
 */
const CONTENT_PATH = /(^|\/)(docs|alert-rules|blog)(\/|$)|(^|\/)integrations\/[^/]/;

export default function SearchBarWrapper(props: Props): ReactNode {
  const { pathname } = useLocation();
  if (!CONTENT_PATH.test(pathname)) return null;
  return <SearchBar {...props} />;
}
