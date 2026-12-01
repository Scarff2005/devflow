package com.devflow.util;

import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Pageable;
import org.springframework.data.domain.Sort;

import java.util.Set;

public final class PageRequestFactory {

    private PageRequestFactory() {
    }

    public static Pageable create(int page, int size, String sort, Set<String> allowedSorts, String defaultSort) {
        int safePage = Math.max(0, page);
        int safeSize = Math.min(Math.max(1, size), 100);
        String property = defaultSort;
        Sort.Direction direction = Sort.Direction.DESC;

        if (sort != null && !sort.isBlank()) {
            String[] parts = sort.split(",");
            String requested = parts[0].trim();
            if (allowedSorts.contains(requested)) {
                property = requested;
            }
            if (parts.length > 1 && "asc".equalsIgnoreCase(parts[1].trim())) {
                direction = Sort.Direction.ASC;
            }
        }
        return PageRequest.of(safePage, safeSize, Sort.by(direction, property));
    }

    /**
     * SQL Server rejects ORDER BY clauses that repeat a column, which is exactly what
     * happens when a derived query (OrderBy...) also receives a sorted Pageable. Repositories
     * therefore stay unsorted and callers supply the ordering here.
     */
    public static Pageable withDefaultSort(Pageable pageable, Sort defaultSort) {
        if (pageable == null) {
            return PageRequest.of(0, 20, defaultSort);
        }
        if (pageable.getSort().isSorted()) {
            return pageable;
        }
        return PageRequest.of(pageable.getPageNumber(), pageable.getPageSize(), defaultSort);
    }
}
