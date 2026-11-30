/**
 * This is a Helper for mocking OneCX components in tests
 */

/* eslint-disable @angular-eslint/component-selector */
import { Component, Input } from '@angular/core'

@Component({
  selector: 'ocx-portal-page',
  template: '<ng-content></ng-content>',
  standalone: true
})
export class MockPortalPageComponent {
  @Input() pageRoles: any
  @Input() helpArticleId: any
}

@Component({
  selector: 'ocx-page-header',
  template: '<ng-content></ng-content>',
  standalone: true
})
export class MockPageHeaderComponent {
  @Input() header: any
  @Input() subheader: any
  @Input() actions: any
}

@Component({
  selector: 'ocx-search-header',
  template: '<ng-content></ng-content>',
  standalone: true
})
export class MockOcxSearchHeaderComponent {
  @Input() actions: any
  @Input() header: any
  @Input() subheader: any
  @Input() searchConfig: any
  @Input() manualBreadcrumbs: any
  @Input() resetButtonAriaLabel: any
  @Input() resetButtonTooltip: any
  @Input() ocxLoadingIndicator: boolean | undefined
}

@Component({
  selector: 'ocx-data-view',
  template: '<ng-content></ng-content>',
  standalone: true
})
export class MockDataViewComponent {
  @Input() data: any
  @Input() supportedViewLayouts: any
  @Input() layout: any
  @Input() columns: any
  @Input() displayedColumnKeys: any
  @Input() viewPermission: any
  @Input() editPermission: any
  @Input() deletePermission: any
  @Input() additionalActions: any
  @Input() paginator: any
  @Input() listGridPaginator: any
  @Input() tablePaginator: any
  @Input() pageSize: any
  @Input() pageSizes: any
  @Input() emptyResultsMessage: any
  @Input() disableFilterView: any
  @Input() clientSideFiltering: any
  @Input() clientSideSorting: any
  @Input() filters: any
  @Input() sortField: any
  @Input() sortDirection: any
  @Input() actionColumnPosition: any
  @Input() filtered: any
  @Input() sorted: any
  @Input() editItem: any
  @Input() deleteItem: any
  @Input() dataViewLayoutChange: any
}

@Component({
  selector: 'ocx-content',
  template: '<ng-content></ng-content>',
  standalone: true
})
export class MockOcxContentComponent {}

// Import this to your TestBed
export const ONECX_MOCK_COMPONENTS = [
  MockPortalPageComponent,
  MockPageHeaderComponent,
  MockOcxContentComponent,
  MockOcxSearchHeaderComponent,
  MockDataViewComponent
]
