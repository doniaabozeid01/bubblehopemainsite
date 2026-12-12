import { Component, OnDestroy, OnInit } from '@angular/core';

@Component({
  selector: 'app-auth-layout',
  templateUrl: './auth-layout.component.html',
  styleUrls: ['./auth-layout.component.scss']
})
export class AuthLayoutComponent implements OnInit, OnDestroy {
  ngOnInit(): void {
    document.documentElement.classList.add('auth-bleed');
  }

  ngOnDestroy(): void {
    document.documentElement.classList.remove('auth-bleed');
  }
}
